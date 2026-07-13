/**
 * 姿态提取服务
 *
 * 使用 MediaPipe Tasks Vision 的 PoseLandmarker 从视频中逐帧提取人体姿态，
 * 并将 MediaPipe 33 个 landmark 映射到项目定义的 13 个 JointName。
 *
 * 设计原则：
 * - 坐标归一化到 0-1 范围（与 PoseReplay SVG viewBox 0 0 1 1 一致）
 * - 低置信度点（visibility < 阈值）被标记为 null 并跳过
 * - 模型与 wasm 均自托管于 public/mediapipe/，确保中国大陆访问稳定性
 * - 处理完成后需调用 close() 释放 landmarker 资源
 */
import {
  PoseLandmarker,
  FilesetResolver,
  type PoseLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import type { PoseFrame, JointName, StageType } from '../data/types';

/** MediaPipe pose_landmarker_lite 模型（自托管，避免依赖 storage.googleapis.com） */
const MODEL_URL = '/mediapipe/pose_landmarker_lite.task';

/** MediaPipe wasm 运行时（自托管，避免依赖 cdn.jsdelivr.net） */
const WASM_CDN = '/mediapipe/wasm';

/** 默认 visibility 阈值，低于此值的 landmark 视为不可见 */
const DEFAULT_VISIBILITY_THRESHOLD = 0.5;

/** 默认采样步长（每 N 帧检测一次），1 表示逐帧检测 */
const DEFAULT_SAMPLE_STRIDE = 1;

/** 缓存已初始化的 PoseLandmarker 实例，避免重复加载模型 */
let cachedLandmarker: PoseLandmarker | null = null;
/** 记录当前 landmarker 使用的 delegate，用于运行时回退判断 */
let currentDelegate: 'GPU' | 'CPU' = 'GPU';
/** 标记是否已尝试过 CPU 回退，避免无限重建 */
let cpuFallbackAttempted = false;

/** 创建 landmarker 的公共选项（除 delegate 外） */
function landmarkerOptions(delegate: 'GPU' | 'CPU') {
  return {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate,
    },
    runningMode: 'VIDEO' as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };
}

/**
 * 初始化 PoseLandmarker
 *
 * 从 CDN 加载 wasm 运行时与 pose_landmarker_lite 模型。
 * 重复调用时返回已缓存的实例。
 * 优先使用 GPU 加速，失败时回退到 CPU。
 */
export async function initPoseLandmarker(): Promise<PoseLandmarker> {
  // 若已初始化且未关闭，直接复用
  if (cachedLandmarker) {
    return cachedLandmarker;
  }

  const fileset = await FilesetResolver.forVisionTasks(WASM_CDN);

  // 优先 GPU，失败回退 CPU（部分浏览器/虚拟机/无头环境 GPU 不可用）
  try {
    const landmarker = await PoseLandmarker.createFromOptions(fileset, landmarkerOptions('GPU'));
    cachedLandmarker = landmarker;
    currentDelegate = 'GPU';
    return landmarker;
  } catch (gpuErr) {
    console.warn('[PoseExtraction] GPU createFromOptions 失败，回退到 CPU:', gpuErr);
    const landmarker = await PoseLandmarker.createFromOptions(fileset, landmarkerOptions('CPU'));
    cachedLandmarker = landmarker;
    currentDelegate = 'CPU';
    cpuFallbackAttempted = true;
    return landmarker;
  }
}

/**
 * 运行时 GPU→CPU 回退
 *
 * MediaPipe 的 GPU delegate 可能在 createFromOptions 时成功（惰性初始化），
 * 但在 detectForVideo 时才真正启动 GPU 计算图并失败（StartGraph failed）。
 * 此函数在检测抛错时调用，销毁 GPU landmarker 并用 CPU 重建。
 */
async function fallbackToCpu(fileset?: unknown): Promise<PoseLandmarker> {
  if (cpuFallbackAttempted) {
    // 已经是 CPU 仍失败，不再重建
    throw new Error('CPU delegate 下 detectForVideo 仍然失败');
  }
  console.warn('[PoseExtraction] detectForVideo 运行时失败，重建为 CPU delegate');
  if (cachedLandmarker) {
    try { cachedLandmarker.close(); } catch { /* ignore */ }
    cachedLandmarker = null;
  }
  const fs = fileset ?? await FilesetResolver.forVisionTasks(WASM_CDN);
  const landmarker = await PoseLandmarker.createFromOptions(fs as never, landmarkerOptions('CPU'));
  cachedLandmarker = landmarker;
  currentDelegate = 'CPU';
  cpuFallbackAttempted = true;
  return landmarker;
}

/**
 * 释放已初始化的 PoseLandmarker 资源
 */
export function disposePoseLandmarker(): void {
  if (cachedLandmarker) {
    try { cachedLandmarker.close(); } catch { /* ignore */ }
    cachedLandmarker = null;
  }
  // 重置状态，下次初始化可重新尝试 GPU
  currentDelegate = 'GPU';
  cpuFallbackAttempted = false;
}

/** 姿态提取选项 */
export interface ExtractPoseOptions {
  /** visibility 低于此值的 landmark 标记为 null */
  visibilityThreshold?: number;
  /** 采样步长，1 表示逐帧检测 */
  sampleStride?: number;
  /** 进度回调，参数为 0-1 的进度值 */
  onProgress?: (progress: number) => void;
}

/**
 * 将 MediaPipe 33 个 landmark 映射到项目的 13 个 JointName
 *
 * 返回的 points 中：
 * - 坐标已归一化到 0-1（MediaPipe 输出本身就是归一化的）
 * - 低置信度点为 undefined（与 Partial 类型兼容，运行时跳过）
 *
 * 注意：PoseFrame.points 的类型为 Record<JointName, [number, number]>，
 * 这里返回的可空类型由调用方在组装 PoseFrame 时处理（填充默认值或跳过）。
 */
function mapLandmarksToJoints(
  landmarks: NormalizedLandmark[],
  visibilityThreshold: number
): Partial<Record<JointName, [number, number]>> {
  const pick = (idx: number): [number, number] | undefined => {
    const lm = landmarks[idx];
    if (!lm || lm.visibility === undefined || lm.visibility < visibilityThreshold) {
      return undefined;
    }
    // MediaPipe 坐标已归一化到 0-1，x 向右增、y 向下增
    return [lm.x, lm.y];
  };

  // head 使用鼻尖（landmark[0]），若不可见则尝试左右耳中点
  let head: [number, number] | undefined = pick(0);
  if (!head) {
    const leftEar = pick(7);
    const rightEar = pick(8);
    if (leftEar && rightEar) {
      head = [(leftEar[0] + rightEar[0]) / 2, (leftEar[1] + rightEar[1]) / 2];
    }
  }

  const result: Partial<Record<JointName, [number, number]>> = {};
  if (head) result.head = head;
  const ls = pick(11); if (ls) result.leftShoulder = ls;
  const rs = pick(12); if (rs) result.rightShoulder = rs;
  const le = pick(13); if (le) result.leftElbow = le;
  const re = pick(14); if (re) result.rightElbow = re;
  const lw = pick(15); if (lw) result.leftWrist = lw;
  const rw = pick(16); if (rw) result.rightWrist = rw;
  const lh = pick(23); if (lh) result.leftHip = lh;
  const rh = pick(24); if (rh) result.rightHip = rh;
  const lk = pick(25); if (lk) result.leftKnee = lk;
  const rk = pick(26); if (rk) result.rightKnee = rk;
  const la = pick(27); if (la) result.leftAnkle = la;
  const ra = pick(28); if (ra) result.rightAnkle = ra;
  return result;
}

/**
 * 用有效邻近帧的点填补当前帧缺失的关节
 *
 * 在低置信度帧中，部分关节可能为 null。
 * 为保证 PoseFrame.points 的类型完整（Record<JointName, [number, number]>），
 * 使用前后帧的最近有效值进行填补；若全片都无该关节的有效值，则使用默认中性位置。
 */
function fillMissingJoints(
  frames: PoseFrame[],
  defaultValue: [number, number] = [0.5, 0.5]
): PoseFrame[] {
  if (frames.length === 0) return frames;

  const jointNames: JointName[] = [
    'head',
    'leftShoulder',
    'rightShoulder',
    'leftElbow',
    'rightElbow',
    'leftWrist',
    'rightWrist',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
    'leftAnkle',
    'rightAnkle',
  ];

  // 为每个关节构建有效值索引（按帧序）
  const validIndex: Record<JointName, number[]> = {
    head: [],
    leftShoulder: [],
    rightShoulder: [],
    leftElbow: [],
    rightElbow: [],
    leftWrist: [],
    rightWrist: [],
    leftHip: [],
    rightHip: [],
    leftKnee: [],
    rightKnee: [],
    leftAnkle: [],
    rightAnkle: [],
  };

  // 先扫描所有帧，记录每个关节的有效帧索引
  const rawPoints: Partial<Record<JointName, [number, number]>>[] = frames.map((f, frameIdx) => {
    // 这一帧的原始可空点
    const partial: Partial<Record<JointName, [number, number]>> = {};
    for (const name of jointNames) {
      const p = f.points[name];
      // [0,0] 是 extractPoseFrames 中缺失关节的占位值，视为无效
      if (p && (p[0] !== 0 || p[1] !== 0)) {
        partial[name] = p;
        validIndex[name].push(frameIdx);
      }
      // 不再保留 [0,0] 占位，让后续填补逻辑用邻近有效帧替换
    }
    return partial;
  });

  // 为每个关节填补缺失值
  return frames.map((frame, frameIdx) => {
    const filledPoints: Record<JointName, [number, number]> = {
      head: defaultValue,
      leftShoulder: defaultValue,
      rightShoulder: defaultValue,
      leftElbow: defaultValue,
      rightElbow: defaultValue,
      leftWrist: defaultValue,
      rightWrist: defaultValue,
      leftHip: defaultValue,
      rightHip: defaultValue,
      leftKnee: defaultValue,
      rightKnee: defaultValue,
      leftAnkle: defaultValue,
      rightAnkle: defaultValue,
    };

    for (const name of jointNames) {
      const raw = rawPoints[frameIdx]?.[name];
      if (raw) {
        filledPoints[name] = raw;
      } else {
        // 找最近的有效的帧
        const indices = validIndex[name];
        if (indices.length === 0) {
          filledPoints[name] = defaultValue;
        } else {
          // 线性查找最近的索引
          let nearest = indices[0];
          let minDist = Math.abs(nearest - frameIdx);
          for (const idx of indices) {
            const d = Math.abs(idx - frameIdx);
            if (d < minDist) {
              minDist = d;
              nearest = idx;
            }
          }
          filledPoints[name] = frames[nearest].points[name];
        }
      }
    }

    return { ...frame, points: filledPoints };
  });
}

/**
 * 从视频元素中逐帧提取姿态序列
 *
 * 调用方需先将视频加载到 HTMLVideoElement 并等待 canplay 事件。
 * 本函数通过 seek + detectForVideo 的方式逐帧采样。
 *
 * @param videoElement 已加载视频的 HTMLVideoElement
 * @param options 提取选项（采样步长、置信度阈值、进度回调）
 * @returns PoseFrame[]，每帧的 t 为视频时间戳（秒），stage 暂为 'READY'（后续由 strokeDetection 划分）
 */
export async function extractPoseFrames(
  videoElement: HTMLVideoElement,
  options: ExtractPoseOptions = {}
): Promise<PoseFrame[]> {
  const {
    visibilityThreshold = DEFAULT_VISIBILITY_THRESHOLD,
    sampleStride = DEFAULT_SAMPLE_STRIDE,
    onProgress,
  } = options;

  const landmarker = await initPoseLandmarker();
  // 使用可变引用，便于运行时 GPU→CPU 回退后替换实例
  let activeLandmarker = landmarker;

  const duration = videoElement.duration;
  if (!isFinite(duration) || duration <= 0) {
    throw new Error('视频时长无效，请确认视频已正确加载');
  }

  const fps = 30; // 假设 30fps，用于计算采样时间点
  const totalFrames = Math.floor(duration * fps);
  const sampledIndices: number[] = [];
  for (let i = 0; i < totalFrames; i += sampleStride) {
    sampledIndices.push(i);
  }

  // DEBUG 开关：通过 window 上挂载标志或 localStorage 控制输出
  const DEBUG =
    (typeof window !== 'undefined' &&
      (window as unknown as { __RT_DEBUG_POSE?: boolean }).__RT_DEBUG_POSE) ||
    (typeof localStorage !== 'undefined' &&
      localStorage.getItem('rt_debug_pose') === '1');

  // 确保 video 元素已准备好首帧解码：
  // 某些浏览器在 video 未"激活"前，seek 后画面不会真正解码到 GPU 纹理，
  // 导致 detectForVideo 拿到空帧。通过 play()->pause() 强制解码管线启动。
  try {
    videoElement.muted = true;
    await videoElement.play();
    videoElement.pause();
  } catch {
    // 自动播放被阻止等情况，忽略，后续 seek 仍可工作
  }

  const rawFrames: PoseFrame[] = [];
  // 用于检测的临时点集合（可空）
  const partialFrames: Array<{ t: number; partial: Partial<Record<JointName, [number, number]>> }> = [];

  let detectedCount = 0;
  let emptyCount = 0;
  let firstDetectedLogged = false;
  let runtimeFallbackDone = false;

  for (let s = 0; s < sampledIndices.length; s++) {
    const frameIdx = sampledIndices[s];
    const timestampSec = frameIdx / fps;
    const timestampMs = Math.floor(timestampSec * 1000);

    // seek 视频并等待帧真正解码呈现
    await seekToReadyFrame(videoElement, timestampSec);

    let result: PoseLandmarkerResult;
    try {
      result = activeLandmarker.detectForVideo(videoElement, timestampMs);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      // 运行时 GPU 失败（StartGraph failed 等）：回退到 CPU 并重试本帧
      if (!runtimeFallbackDone && currentDelegate === 'GPU') {
        if (DEBUG) console.warn('[PoseExtraction] detectForVideo GPU 失败，回退 CPU. err=' + errMsg);
        try {
          activeLandmarker = await fallbackToCpu();
          runtimeFallbackDone = true;
          // 重试本帧
          try {
            result = activeLandmarker.detectForVideo(videoElement, timestampMs);
          } catch (e2) {
            const m2 = e2 instanceof Error ? e2.message : String(e2);
            emptyCount++;
            if (DEBUG) console.warn('[PoseExtraction] CPU 重试仍失败 frame=' + frameIdx + ' err=' + m2);
            partialFrames.push({ t: timestampSec, partial: {} });
            if (onProgress) onProgress((s + 1) / sampledIndices.length);
            continue;
          }
        } catch (fbErr) {
          emptyCount++;
          if (DEBUG) console.warn('[PoseExtraction] CPU 回退失败: ' + (fbErr instanceof Error ? fbErr.message : String(fbErr)));
          partialFrames.push({ t: timestampSec, partial: {} });
          if (onProgress) onProgress((s + 1) / sampledIndices.length);
          continue;
        }
      } else {
        // 已是 CPU 或已回退过，直接跳过
        emptyCount++;
        if (DEBUG && emptyCount <= 3) console.warn('[PoseExtraction] detectForVideo 抛错 frame=' + frameIdx + ' err=' + errMsg);
        partialFrames.push({ t: timestampSec, partial: {} });
        if (onProgress) onProgress((s + 1) / sampledIndices.length);
        continue;
      }
    }

    if (result.landmarks && result.landmarks.length > 0) {
      const partial = mapLandmarksToJoints(result.landmarks[0], visibilityThreshold);
      partialFrames.push({ t: timestampSec, partial });
      detectedCount++;
      if (DEBUG && !firstDetectedLogged) {
        firstDetectedLogged = true;
        const lm = result.landmarks[0];
        console.log(
          '[PoseExtraction] 首次检测到人 frame=' + frameIdx +
          ' lmCount=' + lm.length +
          ' nose=' + JSON.stringify(lm[0]) +
          ' delegate=' + currentDelegate
        );
      }
    } else {
      emptyCount++;
      partialFrames.push({ t: timestampSec, partial: {} });
    }

    // 汇报进度
    if (onProgress) {
      onProgress((s + 1) / sampledIndices.length);
    }
  }

  if (DEBUG) {
    console.log(
      '[PoseExtraction] 提取完成 total=' + sampledIndices.length +
      ' detected=' + detectedCount + ' empty=' + emptyCount +
      ' delegate=' + currentDelegate
    );
  }

  // 将可空点转换为 PoseFrame（先用默认值占位，后续 fillMissingJoints 会填补）
  for (const { t, partial } of partialFrames) {
    const points: Record<JointName, [number, number]> = {
      head: partial.head ?? [0, 0],
      leftShoulder: partial.leftShoulder ?? [0, 0],
      rightShoulder: partial.rightShoulder ?? [0, 0],
      leftElbow: partial.leftElbow ?? [0, 0],
      rightElbow: partial.rightElbow ?? [0, 0],
      leftWrist: partial.leftWrist ?? [0, 0],
      rightWrist: partial.rightWrist ?? [0, 0],
      leftHip: partial.leftHip ?? [0, 0],
      rightHip: partial.rightHip ?? [0, 0],
      leftKnee: partial.leftKnee ?? [0, 0],
      rightKnee: partial.rightKnee ?? [0, 0],
      leftAnkle: partial.leftAnkle ?? [0, 0],
      rightAnkle: partial.rightAnkle ?? [0, 0],
    };
    // stage 暂设为 READY，后续由 strokeDetection 划分
    const stage: StageType = 'READY';
    rawFrames.push({ t, stage, points });
  }

  // 填补缺失关节
  const filledFrames = fillMissingJoints(rawFrames);

  return filledFrames;
}

/**
 * 将视频 seek 到指定时间并等待目标帧真正解码呈现
 *
 * 关键点：'seeked' 事件只表示 seek 完成，不保证帧已解码到 GPU 纹理。
 * 直接在 seeked 后调用 detectForVideo 会拿到空帧（landmarks.length === 0）。
 *
 * 方案：seeked 后使用 requestVideoFrameCallback 等待下一帧被实际绘制，
 * 这是浏览器提供的"视频帧已就绪"信号，能可靠保证 detectForVideo 拿到画面。
 * 对不支持 rVFC 的环境，回退到多重 rAF + 微延迟。
 */
function seekToReadyFrame(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      resolve();
    };

    // 安全超时，避免 rVFC 未触发时卡死
    const timeout = setTimeout(finish, 500);

    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      // seek 完成，等待帧实际解码呈现
      if ('requestVideoFrameCallback' in video) {
        // rVFC 在新视频帧被提交到合成器时触发
        (video as HTMLVideoElement & {
          requestVideoFrameCallback: (cb: (now: number, metadata: unknown) => void) => number;
        }).requestVideoFrameCallback(() => {
          clearTimeout(timeout);
          finish();
        });
      } else {
        // 回退：双重 rAF + 微延迟，给解码器时间
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            clearTimeout(timeout);
            finish();
          });
        });
      }
    };

    video.addEventListener('seeked', onSeeked);
    video.currentTime = timeSec;
  });
}
