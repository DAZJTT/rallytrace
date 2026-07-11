/**
 * 姿态提取服务
 *
 * 使用 MediaPipe Tasks Vision 的 PoseLandmarker 从视频中逐帧提取人体姿态，
 * 并将 MediaPipe 33 个 landmark 映射到项目定义的 13 个 JointName。
 *
 * 设计原则：
 * - 坐标归一化到 0-1 范围（与 PoseReplay SVG viewBox 0 0 1 1 一致）
 * - 低置信度点（visibility < 阈值）被标记为 null 并跳过
 * - 模型与 wasm 均从 CDN 加载，无需本地静态资源
 * - 处理完成后需调用 close() 释放 landmarker 资源
 */
import {
  PoseLandmarker,
  FilesetResolver,
  type PoseLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import type { PoseFrame, JointName, StageType } from '../data/types';

/** MediaPipe pose_landmarker_lite 模型 CDN 地址 */
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

/** MediaPipe wasm 运行时 CDN 地址 */
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';

/** 默认 visibility 阈值，低于此值的 landmark 视为不可见 */
const DEFAULT_VISIBILITY_THRESHOLD = 0.5;

/** 默认采样步长（每 N 帧检测一次），1 表示逐帧检测 */
const DEFAULT_SAMPLE_STRIDE = 1;

/** 缓存已初始化的 PoseLandmarker 实例，避免重复加载模型 */
let cachedLandmarker: PoseLandmarker | null = null;

/**
 * 初始化 PoseLandmarker
 *
 * 从 CDN 加载 wasm 运行时与 pose_landmarker_lite 模型。
 * 重复调用时返回已缓存的实例。
 */
export async function initPoseLandmarker(): Promise<PoseLandmarker> {
  // 若已初始化且未关闭，直接复用
  if (cachedLandmarker) {
    return cachedLandmarker;
  }

  const fileset = await FilesetResolver.forVisionTasks(WASM_CDN);
  const landmarker = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  cachedLandmarker = landmarker;
  return landmarker;
}

/**
 * 释放已初始化的 PoseLandmarker 资源
 */
export function disposePoseLandmarker(): void {
  if (cachedLandmarker) {
    cachedLandmarker.close();
    cachedLandmarker = null;
  }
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
      if (p && p[0] !== 0 && p[1] !== 0) {
        // 简单判断非默认占位（0,0 视为无效）
        partial[name] = p;
        validIndex[name].push(frameIdx);
      } else if (p) {
        partial[name] = p;
      }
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

  const rawFrames: PoseFrame[] = [];
  // 用于检测的临时点集合（可空）
  const partialFrames: Array<{ t: number; partial: Partial<Record<JointName, [number, number]>> }> = [];

  for (let s = 0; s < sampledIndices.length; s++) {
    const frameIdx = sampledIndices[s];
    const timestampSec = frameIdx / fps;
    const timestampMs = Math.floor(timestampSec * 1000);

    // seek 视频
    await seekTo(videoElement, timestampSec);

    // 等待一帧确保视频画面已更新
    await waitForRender();

    let result: PoseLandmarkerResult;
    try {
      result = landmarker.detectForVideo(videoElement, timestampMs);
    } catch {
      // 检测失败时跳过该帧
      partialFrames.push({ t: timestampSec, partial: {} });
      continue;
    }

    if (result.landmarks && result.landmarks.length > 0) {
      const partial = mapLandmarksToJoints(result.landmarks[0], visibilityThreshold);
      partialFrames.push({ t: timestampSec, partial });
    } else {
      partialFrames.push({ t: timestampSec, partial: {} });
    }

    // 汇报进度
    if (onProgress) {
      onProgress((s + 1) / sampledIndices.length);
    }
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
 * 将视频 seek 到指定时间并等待 seeked 事件
 */
function seekTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = timeSec;
  });
}

/**
 * 等待一帧渲染（requestAnimationFrame）
 */
function waitForRender(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}
