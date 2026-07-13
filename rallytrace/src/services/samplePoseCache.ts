/**
 * 示例球员视频预提取与缓存
 *
 * 示例球员 session 使用真实视频（/sample/正式测试视频.mp4），
 * 通过 processVideo 完整流程生成骨架帧 + 击球检测 + 指标计算 + 质量评估。
 *
 * 流程：
 * 1. 首次访问示例 session 时，fetch 示例视频为 File
 * 2. 调用 processVideo 完成提取+检测+计算
 * 3. 结果缓存在内存，后续访问直接复用
 */
import type { PoseFrame, StrokeRep, MetricSet, TrainingSession } from '../data/types';
import { processVideo, type VideoProcessResult } from './videoProcessor';

/** 示例视频 URL */
const SAMPLE_VIDEO_URL = '/sample/正式测试视频.mp4';

/** 示例球员完整提取结果 */
export interface SampleProcessResult {
  frames: PoseFrame[];
  strokes: StrokeRep[];
  metrics: MetricSet[];
  quality: TrainingSession['quality'];
}

/** 内存缓存 */
let cachedResult: SampleProcessResult | null = null;

/** 提取中的 Promise（避免并发重复提取） */
let extractingPromise: Promise<SampleProcessResult> | null = null;

/**
 * Fetch 示例视频并转为 File 对象
 */
async function fetchSampleVideoAsFile(): Promise<File> {
  const response = await fetch(SAMPLE_VIDEO_URL);
  if (!response.ok) throw new Error('示例视频下载失败');
  const blob = await response.blob();
  return new File([blob], '正式测试视频.mp4', { type: 'video/mp4' });
}

/**
 * 将 VideoProcessResult 转换为 SampleProcessResult
 *
 * processVideo 返回的 DetectedStroke 和 MetricSet 需要补全为完整类型
 */
function convertResult(result: VideoProcessResult): SampleProcessResult {
  const strokes: StrokeRep[] = result.strokes.map((ds, idx) => ({
    id: ds.id,
    startSec: ds.startSec,
    peakSec: ds.peakSec,
    endSec: ds.endSec,
    detectionConfidence: ds.detectionConfidence,
    userStatus: 'VALID' as const,
    metrics: result.metrics[idx] ?? result.metrics[0],
  }));

  return {
    frames: result.frames,
    strokes,
    metrics: result.metrics,
    quality: {
      fps: result.quality.fps,
      width: result.quality.width,
      height: result.quality.height,
      cameraStability: result.quality.cameraStability,
      fullBodyVisibility: result.quality.fullBodyVisibility,
      medianLandmarkConfidence: result.quality.medianLandmarkConfidence,
      candidateStrokeCount: result.quality.candidateStrokeCount,
      passed: result.quality.passed,
      warnings: result.quality.warnings,
    },
  };
}

/**
 * 提取示例视频的完整分析结果
 *
 * 首次调用时启动 processVideo，结果缓存。
 * 并发调用时复用同一个 Promise，避免重复提取。
 */
export async function getSamplePoseFrames(): Promise<PoseFrame[]> {
  const result = await getSampleProcessResult();
  return result.frames;
}

/**
 * 获取示例球员完整处理结果（骨架 + 击球 + 指标 + 质量）
 */
export async function getSampleProcessResult(): Promise<SampleProcessResult> {
  if (cachedResult) return cachedResult;
  if (extractingPromise) return extractingPromise;

  extractingPromise = (async () => {
    console.log('[SamplePoseCache] 开始处理示例视频...');
    const file = await fetchSampleVideoAsFile();
    const result = await processVideo(file, 'SIDE_PROFILE', (stage, progress) => {
      if (progress > 0 && Math.floor(progress * 10) % 2 === 0) {
        console.log('[SamplePoseCache] ' + stage + ' ' + Math.round(progress * 100) + '%');
      }
    });
    const converted = convertResult(result);
    cachedResult = converted;
    console.log(
      '[SamplePoseCache] 处理完成：' +
      converted.frames.length + ' 帧，' +
      converted.strokes.length + ' 个击球'
    );
    return converted;
  })();

  try {
    return await extractingPromise;
  } finally {
    extractingPromise = null;
  }
}

/**
 * 判断示例骨架是否已缓存
 */
export function isSamplePoseCached(): boolean {
  return cachedResult !== null;
}

/**
 * 清除示例骨架缓存（用于调试）
 */
export function clearSamplePoseCache(): void {
  cachedResult = null;
}
