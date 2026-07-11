/**
 * 视频处理编排服务
 *
 * 编排整个视频处理流程：
 * 1. 加载视频文件到 HTMLVideoElement
 * 2. 逐帧提取姿态（poseExtraction）
 * 3. 检测候选击球片段（strokeDetection）
 * 4. 计算每个击球的指标（metricsCalculator）
 * 5. 汇总质量评估
 *
 * 资源管理：
 * - 视频对象 URL 在处理完成后释放（revokeObjectURL）
 * - PoseLandmarker 在处理完成后关闭（disposePoseLandmarker）
 */
import type { CaptureMode, MetricSet, PoseFrame } from '../data/types';
import { extractPoseFrames, disposePoseLandmarker } from './poseExtraction';
import { detectStrokes, type DetectedStroke } from './strokeDetection';
import { calculateMetrics, calculateShoulderWidth } from './metricsCalculator';

/** 视频处理结果 */
export interface VideoProcessResult {
  frames: PoseFrame[];
  strokes: DetectedStroke[];
  metrics: MetricSet[];
  quality: {
    fps: number;
    width: number;
    height: number;
    cameraStability: number;
    fullBodyVisibility: number;
    medianLandmarkConfidence: number;
    candidateStrokeCount: number;
    passed: boolean;
    warnings: string[];
  };
}

/** 处理阶段 */
export type ProcessStage =
  | 'loading'
  | 'extracting_pose'
  | 'detecting_strokes'
  | 'calculating_metrics'
  | 'done'
  | 'error';

/** 假设的帧率 */
const ASSUMED_FPS = 30;

/**
 * 加载视频文件到 HTMLVideoElement
 *
 * 创建 Object URL，设置 video.src，等待 loadedmetadata 事件
 */
function loadVideoIntoElement(file: File, video: HTMLVideoElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const onLoaded = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
      resolve(url);
    };
    const onError = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
      URL.revokeObjectURL(url);
      reject(new Error('视频加载失败，请检查文件格式'));
    };

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);
  });
}

/**
 * 评估视频质量
 */
function assessQuality(
  frames: PoseFrame[],
  strokes: DetectedStroke[],
  videoWidth: number,
  videoHeight: number,
  warnings: string[]
): VideoProcessResult['quality'] {
  // 相机稳定性：基于头部 x 坐标的标准差（越小越稳定）
  let cameraStability = 0.9;
  if (frames.length > 10) {
    const headXs = frames.map((f) => f.points.head[0]);
    const mean = headXs.reduce((a, b) => a + b, 0) / headXs.length;
    const variance = headXs.reduce((a, b) => a + (b - mean) ** 2, 0) / headXs.length;
    const std = Math.sqrt(variance);
    // std < 0.05 视为稳定
    cameraStability = Math.max(0, Math.min(1, 1 - std * 5));
  }

  // 全身可见度：检查关键关节（脚踝）是否有效（非 0,0 占位）
  let fullBodyVisibility = 0;
  if (frames.length > 0) {
    const validAnkleFrames = frames.filter(
      (f) =>
        (f.points.leftAnkle[0] !== 0 || f.points.leftAnkle[1] !== 0) &&
        (f.points.rightAnkle[0] !== 0 || f.points.rightAnkle[1] !== 0)
    ).length;
    fullBodyVisibility = validAnkleFrames / frames.length;
  }

  // 中位置信度：基于手腕关键点的有效率近似
  let medianLandmarkConfidence = 0.7;
  if (frames.length > 0) {
    const validWristFrames = frames.filter(
      (f) =>
        f.points.rightWrist[0] !== 0 && f.points.rightWrist[1] !== 0
    ).length;
    medianLandmarkConfidence = Math.min(0.95, validWristFrames / frames.length);
  }

  // 质量是否通过
  const passed =
    cameraStability > 0.5 &&
    fullBodyVisibility > 0.5 &&
    medianLandmarkConfidence > 0.5 &&
    strokes.length > 0;

  return {
    fps: ASSUMED_FPS,
    width: videoWidth,
    height: videoHeight,
    cameraStability: Math.round(cameraStability * 100) / 100,
    fullBodyVisibility: Math.round(fullBodyVisibility * 100) / 100,
    medianLandmarkConfidence: Math.round(medianLandmarkConfidence * 100) / 100,
    candidateStrokeCount: strokes.length,
    passed,
    warnings,
  };
}

/**
 * 处理视频文件，返回姿态帧、击球片段、指标和质量评估
 *
 * @param videoFile 视频文件
 * @param captureMode 拍摄角度
 * @param onProgress 进度回调
 */
export async function processVideo(
  videoFile: File,
  captureMode: CaptureMode,
  onProgress?: (stage: ProcessStage, progress: number) => void
): Promise<VideoProcessResult> {
  const warnings: string[] = [];
  const video = document.createElement('video');
  let objectUrl: string | null = null;

  try {
    // 阶段 1: 加载视频
    onProgress?.('loading', 0);
    objectUrl = await loadVideoIntoElement(videoFile, video);
    onProgress?.('loading', 1);

    const videoWidth = video.videoWidth || 1280;
    const videoHeight = video.videoHeight || 720;

    // 阶段 2: 提取姿态
    onProgress?.('extracting_pose', 0);
    const frames = await extractPoseFrames(video, {
      sampleStride: 1,
      onProgress: (p) => onProgress?.('extracting_pose', p),
    });
    onProgress?.('extracting_pose', 1);

    if (frames.length === 0) {
      warnings.push('未能从视频中提取任何姿态帧');
    }

    // 检查低置信度帧
    const lowConfFrames = frames.filter(
      (f) => f.points.rightWrist[0] === 0 && f.points.rightWrist[1] === 0
    );
    if (lowConfFrames.length > frames.length * 0.2) {
      warnings.push(`${lowConfFrames.length} 帧姿态置信度较低`);
    }

    // 阶段 3: 检测击球（侧拍视角手腕位移更显著，适当降低阈值）
    onProgress?.('detecting_strokes', 0);
    const { strokes, rawFrames } = detectStrokes(frames, {
      handedness: 'RIGHT',
      minPeakSpeed: captureMode === 'SIDE_PROFILE' ? 0.015 : 0.02,
    });
    onProgress?.('detecting_strokes', 1);

    if (strokes.length === 0) {
      warnings.push('未检测到候选击球片段');
    }

    // 阶段 4: 计算指标
    onProgress?.('calculating_metrics', 0);
    const shoulderWidth = calculateShoulderWidth(rawFrames);
    const metrics: MetricSet[] = strokes.map((stroke, idx) => {
      onProgress?.('calculating_metrics', (idx + 1) / strokes.length);
      return calculateMetrics(stroke, rawFrames, shoulderWidth, 'RIGHT');
    });
    onProgress?.('calculating_metrics', 1);

    // 质量评估
    const quality = assessQuality(
      rawFrames,
      strokes,
      videoWidth,
      videoHeight,
      warnings
    );

    onProgress?.('done', 1);

    return {
      frames: rawFrames,
      strokes,
      metrics,
      quality,
    };
  } catch (err) {
    onProgress?.('error', 0);
    const message = err instanceof Error ? err.message : '视频处理失败';
    warnings.push(message);
    throw err;
  } finally {
    // 释放资源
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    // 释放 PoseLandmarker
    disposePoseLandmarker();
    // 清理 video 元素
    video.removeAttribute('src');
    video.load();
  }
}
