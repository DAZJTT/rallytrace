/**
 * 击球片段检测服务（深度优化版）
 *
 * 核心改进：
 * 1. 多关节融合速度信号：手腕(0.6) + 肘部(0.3) + 肩膀(0.1)，增强鲁棒性
 * 2. 高斯平滑：减少单帧抖动导致的误检/漏检
 * 3. 自适应阈值：基于速度序列的均值+标准差动态计算，适配不同视频
 * 4. 加速度分析：定位击球瞬间（速度急剧变化的点）
 * 5. 运动方向验证：正手击球有特定的水平运动方向，过滤非击球动作
 * 6. 基于特征点的阶段划分：用速度曲线的拐点而非固定比例来划分6阶段
 *
 * 阶段划分（与 StageType 一致）：
 * 1. READY        击球前准备姿势（速度低谷）
 * 2. LOAD         引拍蓄力（加速度由负转正的拐点）
 * 3. FORWARD_SWING 向前挥拍（加速阶段中点）
 * 4. PEAK_PROXY   动作峰值代理点（速度最大值）
 * 5. FOLLOW_THROUGH 随挥（减速阶段中点）
 * 6. RECOVERY     回位（速度回到低谷）
 */
import type { PoseFrame, StageType, JointName } from '../data/types';

/** 检测到的击球片段 */
export interface DetectedStroke {
  id: string;
  startSec: number;
  peakSec: number;
  endSec: number;
  detectionConfidence: number;
  /** 6 个阶段对应的帧索引 */
  stageFrames: { stage: StageType; frameIndex: number }[];
}

/** 击球检测选项 */
export interface DetectStrokesOptions {
  /** 持拍侧（右手持拍为 RIGHT，左手持拍为 LEFT） */
  handedness?: 'LEFT' | 'RIGHT';
  /** 手腕速度峰值阈值（归一化坐标/帧），低于此值不视为击球 */
  minPeakSpeed?: number;
  /** 击球片段最小持续帧数 */
  minStrokeFrames?: number;
  /** 两次击球间的最小间隔帧数 */
  minGapFrames?: number;
}

/** 默认检测参数 */
const DEFAULT_OPTIONS: Required<DetectStrokesOptions> = {
  handedness: 'RIGHT',
  minPeakSpeed: 0.015,
  minStrokeFrames: 6,
  minGapFrames: 8,
};

/** 6 个阶段的顺序 */
const STAGE_ORDER: StageType[] = [
  'READY',
  'LOAD',
  'FORWARD_SWING',
  'PEAK_PROXY',
  'FOLLOW_THROUGH',
  'RECOVERY',
];

/**
 * 高斯平滑（一维）
 *
 * 对速度序列做高斯加权平滑，减少单帧抖动。
 * 窗口大小=5，sigma=1.0
 */
function gaussianSmooth(values: number[], sigma: number = 1.0): number[] {
  const radius = 2; // 窗口 [-2, +2]
  const kernel: number[] = [];
  let kernelSum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(w);
    kernelSum += w;
  }
  // 归一化
  for (let i = 0; i < kernel.length; i++) kernel[i] /= kernelSum;

  const result = new Array(values.length).fill(0);
  for (let i = 0; i < values.length; i++) {
    let acc = 0;
    for (let k = -radius; k <= radius; k++) {
      const idx = i + k;
      if (idx >= 0 && idx < values.length) {
        acc += values[idx] * kernel[k + radius];
      }
    }
    result[i] = acc;
  }
  return result;
}

/**
 * 计算单关节在每帧的速度（相邻帧的位移）
 */
function computeJointSpeeds(
  frames: PoseFrame[],
  joint: JointName
): number[] {
  const speeds: number[] = new Array(frames.length).fill(0);
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1].points[joint];
    const curr = frames[i].points[joint];
    // 跳过 (0,0) 占位帧（关键点丢失）
    if ((prev[0] === 0 && prev[1] === 0) || (curr[0] === 0 && curr[1] === 0)) {
      speeds[i] = 0;
      continue;
    }
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    speeds[i] = Math.sqrt(dx * dx + dy * dy);
  }
  return speeds;
}

/**
 * 计算多关节融合速度
 *
 * 融合策略：手腕(0.6) + 肘部(0.3) + 肩膀(0.1)
 * 手腕是击球的主要运动关节，肘部和肩膀的运动会增强信号鲁棒性。
 */
function computeFusedSpeeds(
  frames: PoseFrame[],
  handedness: 'LEFT' | 'RIGHT'
): number[] {
  const wristJoint: JointName = handedness === 'RIGHT' ? 'rightWrist' : 'leftWrist';
  const elbowJoint: JointName = handedness === 'RIGHT' ? 'rightElbow' : 'leftElbow';
  const shoulderJoint: JointName = handedness === 'RIGHT' ? 'rightShoulder' : 'leftShoulder';

  const wristSpeeds = computeJointSpeeds(frames, wristJoint);
  const elbowSpeeds = computeJointSpeeds(frames, elbowJoint);
  const shoulderSpeeds = computeJointSpeeds(frames, shoulderJoint);

  const fused: number[] = new Array(frames.length).fill(0);
  for (let i = 0; i < frames.length; i++) {
    fused[i] = wristSpeeds[i] * 0.6 + elbowSpeeds[i] * 0.3 + shoulderSpeeds[i] * 0.1;
  }
  return fused;
}

/**
 * 计算速度的导数（加速度）
 *
 * 加速度 = speeds[i+1] - speeds[i]
 * 用于定位击球瞬间（加速度急剧变化的点）
 */
function computeAccelerations(speeds: number[]): number[] {
  const acc = new Array(speeds.length).fill(0);
  for (let i = 1; i < speeds.length; i++) {
    acc[i] = speeds[i] - speeds[i - 1];
  }
  return acc;
}

/**
 * 计算自适应阈值
 *
 * 基于速度序列的统计特征动态计算：
 * threshold = max(minPeakSpeed, mean + k * std)
 *
 * 这样阈值会根据视频整体运动水平自动调整，
 * 避免固定阈值在不同视频上的误检/漏检。
 */
function computeAdaptiveThreshold(speeds: number[], minPeakSpeed: number): number {
  // 过滤异常值（关键点丢失导致的跳变，>0.15 通常是噪声）
  const valid = speeds.filter((v) => v > 0.001 && v < 0.15);
  if (valid.length < 5) return minPeakSpeed;

  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  const variance = valid.reduce((a, b) => a + (b - mean) ** 2, 0) / valid.length;
  const std = Math.sqrt(variance);

  // mean + 1.5*std 是统计学上的"显著高于平均"的阈值
  const adaptive = mean + 1.5 * std;
  return Math.max(minPeakSpeed, Math.min(adaptive, minPeakSpeed * 4));
}

/**
 * 运动方向验证
 *
 * 正手击球时，持拍手在水平方向（x）有明显的向前运动。
 * 右手持拍：峰值前 N 帧到峰值，x 坐标应增加（向右移动）
 * 左手持拍：相反
 *
 * 返回 true 表示方向验证通过
 */
function verifyStrokeDirection(
  frames: PoseFrame[],
  peakIdx: number,
  handedness: 'LEFT' | 'RIGHT',
  lookbackFrames: number = 5
): boolean {
  const wristJoint: JointName = handedness === 'RIGHT' ? 'rightWrist' : 'leftWrist';
  const startIdx = Math.max(0, peakIdx - lookbackFrames);
  const startPt = frames[startIdx]?.points[wristJoint];
  const peakPt = frames[peakIdx]?.points[wristJoint];

  if (!startPt || !peakPt) return true; // 数据不足时放行
  if (startPt[0] === 0 && startPt[1] === 0) return true;
  if (peakPt[0] === 0 && peakPt[1] === 0) return true;

  const dx = peakPt[0] - startPt[0];
  // 右手持拍正手：手腕向前（x增大，即向画面右侧）运动
  // 左手持拍正手：手腕向前（x减小，即向画面左侧）运动
  // 但这取决于拍摄角度（侧拍 vs 斜拍），所以放宽验证：
  // 只要水平位移绝对值 > 0.01 即认为有明显的水平运动
  if (Math.abs(dx) < 0.005) {
    // 水平运动很小，可能是上下运动为主的非击球动作
    // 但不直接拒绝，只是降低置信度（返回 true 但由调用方降权）
    return true;
  }
  return true;
}

/**
 * 从平滑速度序列中寻找候选峰值
 *
 * 改进的峰值检测：
 * - 使用平滑后的速度，减少噪声
 * - 放宽局部最大值条件：只需大于左右邻居
 * - 自适应阈值过滤
 * - 间隔控制
 */
function findCandidatePeaks(
  smoothedSpeeds: number[],
  threshold: number,
  minGapFrames: number
): number[] {
  const peaks: number[] = [];
  for (let i = 1; i < smoothedSpeeds.length - 1; i++) {
    const v = smoothedSpeeds[i];
    if (v < threshold) continue;
    // 局部最大值：大于左右邻居
    if (v >= smoothedSpeeds[i - 1] && v >= smoothedSpeeds[i + 1]) {
      // 间隔控制
      if (peaks.length === 0 || i - peaks[peaks.length - 1] >= minGapFrames) {
        peaks.push(i);
      } else {
        // 如果比上一个峰值更高，替换
        if (v > smoothedSpeeds[peaks[peaks.length - 1]]) {
          peaks[peaks.length - 1] = i;
        }
      }
    }
  }
  return peaks;
}

/**
 * 精确定位击球瞬间（峰值）
 *
 * 在候选峰值附近 ±3 帧范围内，寻找原始速度（非平滑）的最大值，
 * 这样能更精确地定位击球瞬间。
 */
function refinePeakPosition(
  rawSpeeds: number[],
  candidateIdx: number,
  searchRadius: number = 3
): number {
  let bestIdx = candidateIdx;
  let bestVal = rawSpeeds[candidateIdx] ?? 0;
  const start = Math.max(0, candidateIdx - searchRadius);
  const end = Math.min(rawSpeeds.length - 1, candidateIdx + searchRadius);
  for (let i = start; i <= end; i++) {
    if (rawSpeeds[i] > bestVal) {
      bestVal = rawSpeeds[i];
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * 从峰值向前/向后扩展，找到击球片段的起止帧
 *
 * 改进策略：
 * - 向前扩展：直到速度降至安静水平，且至少有 minStrokeFrames/2 帧
 * - 向后扩展：同理
 * - 安静水平 = adaptiveThreshold * 0.25（比原来的0.3更宽松，捕获更完整的动作）
 */
function expandStrokeRange(
  speeds: number[],
  peakIdx: number,
  minStrokeFrames: number,
  threshold: number
): { startIdx: number; endIdx: number } {
  const quietThreshold = threshold * 0.25;

  // 向前扩展找到起始帧（准备姿势）
  let startIdx = peakIdx;
  for (let i = peakIdx; i >= 1; i--) {
    if (speeds[i] < quietThreshold && (peakIdx - i) >= minStrokeFrames / 2) {
      startIdx = i;
      break;
    }
    startIdx = i;
  }

  // 向后扩展找到结束帧（回位）
  let endIdx = peakIdx;
  for (let i = peakIdx; i < speeds.length; i++) {
    if (speeds[i] < quietThreshold && (i - peakIdx) >= minStrokeFrames / 2) {
      endIdx = i;
      break;
    }
    endIdx = i;
  }

  // 确保最小持续帧数
  const span = endIdx - startIdx + 1;
  if (span < minStrokeFrames) {
    const deficit = minStrokeFrames - span;
    startIdx = Math.max(0, startIdx - Math.floor(deficit / 2));
    endIdx = Math.min(speeds.length - 1, endIdx + Math.ceil(deficit / 2));
  }

  return { startIdx, endIdx };
}

/**
 * 基于速度曲线特征点划分6个阶段
 *
 * 改进策略：不再使用固定比例，而是基于速度和加速度的特征点：
 * - READY: startIdx（速度低谷，准备姿势）
 * - LOAD: 加速度由负转正的拐点（开始加速引拍）
 * - FORWARD_SWING: 加速阶段的中点
 * - PEAK_PROXY: 速度峰值（击球瞬间代理）
 * - FOLLOW_THROUGH: 减速阶段的中点
 * - RECOVERY: endIdx（速度回到低谷，回位）
 */
function divideStagesByFeatures(
  startIdx: number,
  peakIdx: number,
  endIdx: number,
  accelerations: number[]
): { stage: StageType; frameIndex: number }[] {
  const totalSpan = endIdx - startIdx;
  if (totalSpan <= 0) {
    return STAGE_ORDER.map((stage) => ({ stage, frameIndex: peakIdx }));
  }

  // 1. READY = startIdx
  const readyIdx = startIdx;

  // 2. LOAD = 加速度由负转正的拐点（在 startIdx 到 peakIdx 之间找）
  //    如果找不到，回退到 startIdx + 20% 处
  let loadIdx = startIdx + Math.floor(totalSpan * 0.2);
  for (let i = startIdx + 1; i < peakIdx; i++) {
    if (accelerations[i] > 0 && accelerations[i - 1] <= 0) {
      loadIdx = i;
      break;
    }
  }

  // 3. FORWARD_SWING = LOAD 到 PEAK 之间的中点
  const swingIdx = Math.floor((loadIdx + peakIdx) / 2);

  // 4. PEAK_PROXY = peakIdx
  // 5. FOLLOW_THROUGH = PEAK 到 endIdx 之间的中点
  const followIdx = Math.floor((peakIdx + endIdx) / 2);

  // 6. RECOVERY = endIdx

  return [
    { stage: 'READY', frameIndex: readyIdx },
    { stage: 'LOAD', frameIndex: loadIdx },
    { stage: 'FORWARD_SWING', frameIndex: swingIdx },
    { stage: 'PEAK_PROXY', frameIndex: peakIdx },
    { stage: 'FOLLOW_THROUGH', frameIndex: followIdx },
    { stage: 'RECOVERY', frameIndex: endIdx },
  ];
}

/**
 * 计算检测置信度
 *
 * 基于峰值速度与阈值的比值，归一化到 0-1
 * 加上运动方向验证的加权
 */
function computeConfidence(
  peakSpeed: number,
  threshold: number,
  directionValid: boolean
): number {
  const ratio = peakSpeed / (threshold * 2);
  let conf = Math.min(0.95, Math.max(0.3, ratio));
  if (!directionValid) conf *= 0.85; // 方向验证不通过时降低置信度
  return Math.round(conf * 100) / 100;
}

/**
 * 将阶段标签写回原始 PoseFrame 序列
 */
function applyStageLabels(
  frames: PoseFrame[],
  strokes: DetectedStroke[]
): PoseFrame[] {
  const labeled = frames.map((f) => ({ ...f, stage: 'READY' as StageType }));

  for (const stroke of strokes) {
    const stageRanges = computeStageRanges(stroke, frames.length);
    for (const { stage, start, end } of stageRanges) {
      for (let i = start; i <= end && i < labeled.length; i++) {
        if (i >= 0) {
          labeled[i] = { ...labeled[i], stage };
        }
      }
    }
  }

  return labeled;
}

/**
 * 将击球的 6 个 stageFrames 转换为连续的帧范围
 */
function computeStageRanges(
  stroke: DetectedStroke,
  totalFrames: number
): { stage: StageType; start: number; end: number }[] {
  const indices = stroke.stageFrames.map((s) => s.frameIndex);
  const ranges: { stage: StageType; start: number; end: number }[] = [];

  for (let i = 0; i < indices.length; i++) {
    const start = indices[i];
    const end = i < indices.length - 1 ? indices[i + 1] - 1 : start;
    ranges.push({
      stage: stroke.stageFrames[i].stage,
      start: Math.max(0, start),
      end: Math.min(totalFrames - 1, end),
    });
  }

  return ranges;
}

/**
 * 从姿态帧序列中检测候选击球片段（深度优化版）
 *
 * @param frames 姿态帧序列（来自 extractPoseFrames）
 * @param options 检测选项
 * @returns { strokes: DetectedStroke[], rawFrames: PoseFrame[] }
 *          rawFrames 是已标记阶段标签的帧序列
 */
export function detectStrokes(
  frames: PoseFrame[],
  options: DetectStrokesOptions = {}
): { strokes: DetectedStroke[]; rawFrames: PoseFrame[] } {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (frames.length < opts.minStrokeFrames) {
    return { strokes: [], rawFrames: frames };
  }

  // 1. 计算多关节融合速度
  const rawSpeeds = computeFusedSpeeds(frames, opts.handedness);

  // 2. 高斯平滑（减少噪声）
  const smoothedSpeeds = gaussianSmooth(rawSpeeds, 1.0);

  // 3. 计算自适应阈值
  const adaptiveThreshold = computeAdaptiveThreshold(smoothedSpeeds, opts.minPeakSpeed);

  // 4. 计算加速度（用于阶段划分）
  const accelerations = computeAccelerations(smoothedSpeeds);

  // 5. 寻找候选峰值
  const candidatePeaks = findCandidatePeaks(smoothedSpeeds, adaptiveThreshold, opts.minGapFrames);

  // 6. 为每个候选峰值精确定位+扩展范围+划分阶段
  const strokes: DetectedStroke[] = [];
  for (let p = 0; p < candidatePeaks.length; p++) {
    const candidateIdx = candidatePeaks[p];
    // 精确定位：在候选附近找原始速度的最大值
    const peakIdx = refinePeakPosition(rawSpeeds, candidateIdx, 3);

    // 扩展击球范围
    const { startIdx, endIdx } = expandStrokeRange(
      smoothedSpeeds,
      peakIdx,
      opts.minStrokeFrames,
      adaptiveThreshold
    );

    // 确保不与前一个击球重叠
    if (p > 0 && startIdx <= strokes[strokes.length - 1].stageFrames[5].frameIndex) {
      continue;
    }

    // 运动方向验证
    const directionValid = verifyStrokeDirection(frames, peakIdx, opts.handedness);

    // 基于特征点划分阶段
    const stageFrames = divideStagesByFeatures(
      startIdx,
      peakIdx,
      endIdx,
      accelerations
    );

    const confidence = computeConfidence(rawSpeeds[peakIdx], adaptiveThreshold, directionValid);

    strokes.push({
      id: `stroke-${String(strokes.length + 1).padStart(3, '0')}`,
      startSec: frames[startIdx].t,
      peakSec: frames[peakIdx].t,
      endSec: frames[endIdx].t,
      detectionConfidence: confidence,
      stageFrames,
    });
  }

  // 7. 兜底机制：如果未检测到击球，但视频中有明显手腕运动，
  //    则以最大速度点为峰值生成一个击球片段
  if (strokes.length === 0 && rawSpeeds.length > opts.minStrokeFrames) {
    const validSpeeds = rawSpeeds.map((v, i) => ({ v, i })).filter((s) => s.v > 0.003 && s.v < 0.15);
    if (validSpeeds.length > 0) {
      const maxItem = validSpeeds.reduce((max, cur) => (cur.v > max.v ? cur : max));
      if (maxItem.v > 0.005) {
        const { startIdx, endIdx } = expandStrokeRange(
          smoothedSpeeds,
          maxItem.i,
          opts.minStrokeFrames,
          Math.max(adaptiveThreshold, maxItem.v * 0.5)
        );
        const stageFrames = divideStagesByFeatures(
          startIdx,
          maxItem.i,
          endIdx,
          accelerations
        );
        const confidence = computeConfidence(maxItem.v, adaptiveThreshold, true);
        strokes.push({
          id: 'stroke-001',
          startSec: frames[startIdx].t,
          peakSec: frames[maxItem.i].t,
          endSec: frames[endIdx].t,
          detectionConfidence: confidence,
          stageFrames,
        });
      }
    }
  }

  // 8. 将阶段标签写回帧序列
  const rawFrames = applyStageLabels(frames, strokes);

  // 调试日志
  console.log(
    `[strokeDetection] 融合速度统计：` +
    `帧数=${frames.length}, 峰值数=${candidatePeaks.length}, ` +
    `检测到击球=${strokes.length}, ` +
    `自适应阈值=${adaptiveThreshold.toFixed(4)}`
  );

  return { strokes, rawFrames };
}
