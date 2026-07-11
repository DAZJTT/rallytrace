/**
 * 击球片段检测服务
 *
 * 从姿态帧序列中检测候选击球片段。算法基于持拍侧手腕的运动模式：
 * 寻找手腕速度的"加速-减速"周期作为击球候选，然后将每个击球划分为 6 个阶段。
 *
 * 阶段划分（与 StageType 一致）：
 * 1. READY        击球前准备姿势
 * 2. LOAD         引拍蓄力（手腕向后/向下运动）
 * 3. FORWARD_SWING 向前挥拍（手腕加速向前）
 * 4. PEAK_PROXY   动作峰值代理点（速度最大或击球瞬间）
 * 5. FOLLOW_THROUGH 随挥（手腕减速继续向前/向上）
 * 6. RECOVERY     回位（手腕回到准备位置）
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
  minPeakSpeed: 0.02,
  minStrokeFrames: 8,
  minGapFrames: 10,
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
 * 计算持拍侧手腕在每帧的速度（相邻帧的位移）
 *
 * 速度 = sqrt(dx² + dy²)，单位为归一化坐标/帧
 */
function computeWristSpeeds(
  frames: PoseFrame[],
  wristJoint: JointName
): number[] {
  const speeds: number[] = new Array(frames.length).fill(0);
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1].points[wristJoint];
    const curr = frames[i].points[wristJoint];
    const dx = curr[0] - prev[0];
    const dy = curr[1] - prev[1];
    speeds[i] = Math.sqrt(dx * dx + dy * dy);
  }
  return speeds;
}

/**
 * 从速度序列中寻找局部峰值（加速-减速周期）
 *
 * 一个峰值需要满足：
 * - 速度高于 minPeakSpeed
 * - 左侧有加速过程（速度递增）
 * - 右侧有减速过程（速度递减）
 */
function findSpeedPeaks(
  speeds: number[],
  minPeakSpeed: number,
  minGapFrames: number
): number[] {
  const peaks: number[] = [];
  for (let i = 2; i < speeds.length - 2; i++) {
    const v = speeds[i];
    if (v < minPeakSpeed) continue;
    // 检查是否为局部最大值
    if (v > speeds[i - 1] && v > speeds[i + 1] && v >= speeds[i - 2] && v >= speeds[i + 2]) {
      // 检查与上一个峰值的间隔
      if (peaks.length === 0 || i - peaks[peaks.length - 1] >= minGapFrames) {
        peaks.push(i);
      }
    }
  }
  return peaks;
}

/**
 * 从峰值向前/向后扩展，找到击球片段的起止帧
 *
 * - 向前扩展：直到手腕速度降至准备状态水平（< minPeakSpeed * 0.3）
 * - 向后扩展：同理
 */
function expandStrokeRange(
  speeds: number[],
  peakIdx: number,
  minStrokeFrames: number,
  threshold: number
): { startIdx: number; endIdx: number } {
  const quietThreshold = threshold * 0.3;

  // 向前扩展找到起始帧
  let startIdx = peakIdx;
  for (let i = peakIdx; i >= 1; i--) {
    if (speeds[i] < quietThreshold && (peakIdx - i) >= minStrokeFrames / 2) {
      startIdx = i;
      break;
    }
    startIdx = i;
  }

  // 向后扩展找到结束帧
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
 * 将击球片段划分为 6 个阶段
 *
 * 划分策略（基于帧序比例）：
 * - READY:        startIdx
 * - LOAD:         startIdx 到 1/3 处
 * - FORWARD_SWING:1/3 到 peakIdx
 * - PEAK_PROXY:   peakIdx
 * - FOLLOW_THROUGH: peakIdx 到 2/3 处（从 peak 到 end）
 * - RECOVERY:     endIdx
 */
function divideStages(
  startIdx: number,
  peakIdx: number,
  endIdx: number
): { stage: StageType; frameIndex: number }[] {
  const totalSpan = endIdx - startIdx;
  if (totalSpan <= 0) {
    // 退化情况：所有阶段指向同一帧
    return STAGE_ORDER.map((stage) => ({ stage, frameIndex: peakIdx }));
  }

  // 各阶段的关键帧索引
  const loadIdx = startIdx + Math.floor(totalSpan * 0.2);
  const swingIdx = startIdx + Math.floor(totalSpan * 0.45);
  const followIdx = peakIdx + Math.max(1, Math.floor((endIdx - peakIdx) * 0.4));

  return [
    { stage: 'READY', frameIndex: startIdx },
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
 * 基于峰值速度与平均速度的比值，归一化到 0-1
 */
function computeConfidence(peakSpeed: number, minPeakSpeed: number): number {
  // 峰值速度越高，置信度越高，上限 0.95
  const ratio = peakSpeed / (minPeakSpeed * 3);
  return Math.min(0.95, Math.max(0.3, ratio));
}

/**
 * 将阶段标签写回原始 PoseFrame 序列
 *
 * 注意：此函数会返回新的 frames 数组，不修改原始数据。
 * 每个击球片段内的帧会被标记为对应阶段，片段外的帧标记为 READY。
 */
function applyStageLabels(
  frames: PoseFrame[],
  strokes: DetectedStroke[]
): PoseFrame[] {
  // 初始化所有帧为 READY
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
 * 从姿态帧序列中检测候选击球片段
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

  // 确定持拍侧手腕关节
  const wristJoint: JointName =
    opts.handedness === 'RIGHT' ? 'rightWrist' : 'leftWrist';

  // 计算手腕速度
  const speeds = computeWristSpeeds(frames, wristJoint);

  // 寻找速度峰值
  const peaks = findSpeedPeaks(speeds, opts.minPeakSpeed, opts.minGapFrames);

  // 为每个峰值扩展击球范围
  const strokes: DetectedStroke[] = [];
  for (let p = 0; p < peaks.length; p++) {
    const peakIdx = peaks[p];
    const { startIdx, endIdx } = expandStrokeRange(
      speeds,
      peakIdx,
      opts.minStrokeFrames,
      opts.minPeakSpeed
    );

    // 确保不与前一个击球重叠
    if (p > 0 && startIdx <= strokes[strokes.length - 1].stageFrames[5].frameIndex) {
      continue;
    }

    const stageFrames = divideStages(startIdx, peakIdx, endIdx);
    const confidence = computeConfidence(speeds[peakIdx], opts.minPeakSpeed);

    strokes.push({
      id: `stroke-${String(p + 1).padStart(3, '0')}`,
      startSec: frames[startIdx].t,
      peakSec: frames[peakIdx].t,
      endSec: frames[endIdx].t,
      detectionConfidence: Math.round(confidence * 100) / 100,
      stageFrames,
    });
  }

  // 将阶段标签写回帧序列
  const rawFrames = applyStageLabels(frames, strokes);

  return { strokes, rawFrames };
}
