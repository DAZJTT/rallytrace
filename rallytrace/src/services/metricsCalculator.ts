/**
 * 指标计算服务
 *
 * 从姿态帧序列计算 MetricSet 的所有字段。
 * 所有几何计算与 forehandAnalysis.ts 中的逻辑保持一致：
 * - 坐标归一化到 0-1
 * - 距离以"肩宽"为单位（shoulderWidth 归一化）
 * - 角度以度为单位
 *
 * 新手补充指标说明：
 * - splitStepDetected: 检测 READY 阶段是否有分腿垫步（双脚短暂靠近再分开）
 * - headStabilityScore: 击球过程中头部位置的标准差倒数（越稳定越高）
 * - nonDominantHandDistance: 非持拍手在挥拍阶段的位移（肩宽比）
 * - kneeExtensionDeg: 击球过程中持拍侧膝盖的伸展角度
 * - stanceWidthShoulderRatio: 站位宽度 / 肩宽
 * - followThroughFinishPosition: 随挥结束位置（肩宽比，相对肩部中心）
 */
import type {
  MetricSet,
  PoseFrame,
  JointName,
  StageType,
} from '../data/types';
import type { DetectedStroke } from './strokeDetection';

/* ===== 几何辅助函数（与 forehandAnalysis.ts 保持一致） ===== */

function dist(a: [number, number], b: [number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
}

/** 肩线水平角度（度） */
function shoulderLineAngle(frame: PoseFrame): number {
  const ls = frame.points.leftShoulder;
  const rs = frame.points.rightShoulder;
  return Math.atan2(rs[1] - ls[1], rs[0] - ls[0]) * (180 / Math.PI);
}

/** 髋线水平角度（度） */
function hipLineAngle(frame: PoseFrame): number {
  const lh = frame.points.leftHip;
  const rh = frame.points.rightHip;
  return Math.atan2(rh[1] - lh[1], rh[0] - lh[0]) * (180 / Math.PI);
}

/** 三点夹角（度），b 为顶点 */
function threePointAngle(
  a: [number, number],
  b: [number, number],
  c: [number, number]
): number {
  const v1x = a[0] - b[0];
  const v1y = a[1] - b[1];
  const v2x = c[0] - b[0];
  const v2y = c[1] - b[1];
  const dot = v1x * v2x + v1y * v2y;
  const mag1 = Math.sqrt(v1x * v1x + v1y * v1y);
  const mag2 = Math.sqrt(v2x * v2x + v2y * v2y);
  if (mag1 === 0 || mag2 === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return Math.acos(cos) * (180 / Math.PI);
}

/* ===== 阶段帧提取 ===== */

/** 从击球的 stageFrames 中按阶段名提取帧索引 */
function getStageFrameIndex(
  stroke: DetectedStroke,
  stage: StageType
): number | null {
  const found = stroke.stageFrames.find((s) => s.stage === stage);
  return found ? found.frameIndex : null;
}

/** 根据帧索引从 frames 中安全取帧 */
function getFrame(frames: PoseFrame[], idx: number | null): PoseFrame | null {
  if (idx === null || idx < 0 || idx >= frames.length) return null;
  return frames[idx];
}

/* ===== 单个指标计算 ===== */

/**
 * 膝部加载角度（度）
 * LOAD 帧中持拍侧膝盖的屈曲角度（髋-膝-踝三点夹角）
 * 角度越小表示屈曲越深（下蹲越深）
 */
function calcKneeLoadAngleDeg(
  loadFrame: PoseFrame | null,
  handedness: 'LEFT' | 'RIGHT'
): number {
  if (!loadFrame) return 0;
  const hip = loadFrame.points[`${handedness.toLowerCase()}Hip` as JointName];
  const knee = loadFrame.points[`${handedness.toLowerCase()}Knee` as JointName];
  const ankle = loadFrame.points[`${handedness.toLowerCase()}Ankle` as JointName];
  return threePointAngle(hip, knee, ankle);
}

/**
 * 肩线旋转代理（度）
 * LOAD 帧与 READY 帧的肩线角度差绝对值
 */
function calcShoulderTurnProxyDeg(
  readyFrame: PoseFrame | null,
  loadFrame: PoseFrame | null
): number {
  if (!readyFrame || !loadFrame) return 0;
  return Math.abs(shoulderLineAngle(loadFrame) - shoulderLineAngle(readyFrame));
}

/**
 * 髋线旋转代理（度）
 * LOAD 帧与 READY 帧的髋线角度差绝对值
 */
function calcHipTurnProxyDeg(
  readyFrame: PoseFrame | null,
  loadFrame: PoseFrame | null
): number {
  if (!readyFrame || !loadFrame) return 0;
  return Math.abs(hipLineAngle(loadFrame) - hipLineAngle(readyFrame));
}

/**
 * 肩髋分离代理（度）
 * 肩线旋转与髋线旋转的差异
 */
function calcSeparationProxyDeg(
  readyFrame: PoseFrame | null,
  loadFrame: PoseFrame | null
): number {
  if (!readyFrame || !loadFrame) return 0;
  const shoulderTurn = Math.abs(shoulderLineAngle(loadFrame) - shoulderLineAngle(readyFrame));
  const hipTurn = Math.abs(hipLineAngle(loadFrame) - hipLineAngle(readyFrame));
  return Math.abs(shoulderTurn - hipTurn);
}

/**
 * 峰值处手腕位置（肩宽比）
 * 相对肩部中心的位置，x 为前移量，y 为高度（负值表示高于肩）
 */
function calcWristPositionAtPeak(
  peakFrame: PoseFrame | null,
  handedness: 'LEFT' | 'RIGHT',
  shoulderWidth: number
): { xShoulderWidths: number; yShoulderWidths: number } {
  if (!peakFrame || shoulderWidth === 0) {
    return { xShoulderWidths: 0, yShoulderWidths: 0 };
  }
  const wrist = peakFrame.points[`${handedness.toLowerCase()}Wrist` as JointName];
  const ls = peakFrame.points.leftShoulder;
  const rs = peakFrame.points.rightShoulder;
  const shoulderCenter: [number, number] = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  return {
    xShoulderWidths: Math.round(((wrist[0] - shoulderCenter[0]) / shoulderWidth) * 100) / 100,
    yShoulderWidths: Math.round(((shoulderCenter[1] - wrist[1]) / shoulderWidth) * 100) / 100,
  };
}

/**
 * 随挥完整度（0-1）
 * 随挥阶段手腕的位移占肩宽的比例，归一化到 0-1
 */
function calcFollowThroughCompleteness(
  peakFrame: PoseFrame | null,
  followFrame: PoseFrame | null,
  shoulderWidth: number
): number {
  if (!peakFrame || !followFrame || shoulderWidth === 0) return 0;
  const peakWrist = peakFrame.points.rightWrist; // 右手持拍
  const followWrist = followFrame.points.rightWrist;
  const displacement = dist(peakWrist, followWrist);
  // 归一化：位移 / (2 * shoulderWidth)，上限 1
  return Math.min(1, Math.round((displacement / (2 * shoulderWidth)) * 100) / 100);
}

/**
 * 分腿垫步检测
 * READY 阶段是否检测到双脚短暂靠近再分开
 * 代理：READY 帧附近踝间距的标准差（变化大则视为有分腿垫步）
 */
function calcSplitStepDetected(
  frames: PoseFrame[],
  readyIdx: number,
  loadIdx: number
): boolean {
  if (readyIdx === loadIdx) return false;
  const ankleDists: number[] = [];
  for (let i = readyIdx; i <= loadIdx && i < frames.length; i++) {
    const f = frames[i];
    ankleDists.push(dist(f.points.leftAnkle, f.points.rightAnkle));
  }
  if (ankleDists.length < 3) return false;
  const mean = ankleDists.reduce((a, b) => a + b, 0) / ankleDists.length;
  const variance =
    ankleDists.reduce((a, b) => a + (b - mean) ** 2, 0) / ankleDists.length;
  // 标准差大于 0.02（归一化坐标）视为有分腿垫步
  return Math.sqrt(variance) > 0.02;
}

/**
 * 头部稳定性评分（0-1）
 * 击球过程中头部位置标准差越小，评分越高
 */
function calcHeadStabilityScore(
  frames: PoseFrame[],
  startIdx: number,
  endIdx: number
): number {
  const headPositions: [number, number][] = [];
  for (let i = startIdx; i <= endIdx && i < frames.length; i++) {
    headPositions.push(frames[i].points.head);
  }
  if (headPositions.length < 2) return 0.5;

  const meanX = headPositions.reduce((a, p) => a + p[0], 0) / headPositions.length;
  const meanY = headPositions.reduce((a, p) => a + p[1], 0) / headPositions.length;
  const variance =
    headPositions.reduce((a, p) => a + (p[0] - meanX) ** 2 + (p[1] - meanY) ** 2, 0) /
    headPositions.length;
  const std = Math.sqrt(variance);
  // std 越小评分越高，std=0 时为 1，std=0.1 时约为 0
  return Math.max(0, Math.min(1, Math.round((1 - std * 10) * 100) / 100));
}

/**
 * 非持拍手位移（肩宽比）
 * 挥拍阶段非持拍手的位移量
 */
function calcNonDominantHandDistance(
  frames: PoseFrame[],
  swingIdx: number,
  peakIdx: number,
  handedness: 'LEFT' | 'RIGHT',
  shoulderWidth: number
): number {
  if (shoulderWidth === 0 || swingIdx === peakIdx) return 0;
  const nonDomJoint: JointName =
    handedness === 'RIGHT' ? 'leftWrist' : 'rightWrist';
  const start = frames[swingIdx]?.points[nonDomJoint];
  const end = frames[peakIdx]?.points[nonDomJoint];
  if (!start || !end) return 0;
  return Math.round((dist(start, end) / shoulderWidth) * 100) / 100;
}

/**
 * 膝盖伸展角度（度）
 * 从 LOAD 到 PEAK 阶段持拍侧膝盖的伸展角度变化
 */
function calcKneeExtensionDeg(
  loadFrame: PoseFrame | null,
  peakFrame: PoseFrame | null,
  handedness: 'LEFT' | 'RIGHT'
): number {
  if (!loadFrame || !peakFrame) return 0;
  const side = handedness.toLowerCase();
  const hipKey = `${side}Hip` as JointName;
  const kneeKey = `${side}Knee` as JointName;
  const ankleKey = `${side}Ankle` as JointName;
  const loadAngle = threePointAngle(
    loadFrame.points[hipKey],
    loadFrame.points[kneeKey],
    loadFrame.points[ankleKey]
  );
  const peakAngle = threePointAngle(
    peakFrame.points[hipKey],
    peakFrame.points[kneeKey],
    peakFrame.points[ankleKey]
  );
  // 伸展 = 角度变大
  return Math.round((peakAngle - loadAngle) * 10) / 10;
}

/**
 * 站位宽度 / 肩宽比
 * READY 帧中踝间距 / 肩宽
 */
function calcStanceWidthShoulderRatio(
  readyFrame: PoseFrame | null,
  shoulderWidth: number
): number {
  if (!readyFrame || shoulderWidth === 0) return 0;
  const ankleDist = dist(readyFrame.points.leftAnkle, readyFrame.points.rightAnkle);
  return Math.round((ankleDist / shoulderWidth) * 100) / 100;
}

/**
 * 随挥结束位置（肩宽比）
 * FOLLOW_THROUGH 帧中持拍手相对肩部中心的位置
 */
function calcFollowThroughFinishPosition(
  followFrame: PoseFrame | null,
  handedness: 'LEFT' | 'RIGHT',
  shoulderWidth: number
): { xShoulderWidths: number; yShoulderWidths: number } {
  if (!followFrame || shoulderWidth === 0) {
    return { xShoulderWidths: 0, yShoulderWidths: 0 };
  }
  const wrist = followFrame.points[`${handedness.toLowerCase()}Wrist` as JointName];
  const ls = followFrame.points.leftShoulder;
  const rs = followFrame.points.rightShoulder;
  const shoulderCenter: [number, number] = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  return {
    xShoulderWidths: Math.round(((wrist[0] - shoulderCenter[0]) / shoulderWidth) * 100) / 100,
    yShoulderWidths: Math.round(((shoulderCenter[1] - wrist[1]) / shoulderWidth) * 100) / 100,
  };
}

/**
 * 计算两个阶段之间的持续时间（毫秒）
 */
function durationBetweenStages(
  frames: PoseFrame[],
  stroke: DetectedStroke,
  startStage: StageType,
  endStage: StageType
): number {
  const startIdx = getStageFrameIndex(stroke, startStage);
  const endIdx = getStageFrameIndex(stroke, endStage);
  if (startIdx === null || endIdx === null) return 0;
  const startFrame = getFrame(frames, startIdx);
  const endFrame = getFrame(frames, endIdx);
  if (!startFrame || !endFrame) return 0;
  return Math.round((endFrame.t - startFrame.t) * 1000);
}

/* ===== 主计算函数 ===== */

/**
 * 计算单个击球的所有指标
 *
 * @param stroke 检测到的击球片段
 * @param frames 完整的姿态帧序列
 * @param shoulderWidth 肩宽（归一化坐标），用于距离归一化
 * @param handedness 持拍侧
 * @returns 完整的 MetricSet
 */
export function calculateMetrics(
  stroke: DetectedStroke,
  frames: PoseFrame[],
  shoulderWidth: number,
  handedness: 'LEFT' | 'RIGHT' = 'RIGHT'
): MetricSet {
  // 提取各阶段帧
  const readyIdx = getStageFrameIndex(stroke, 'READY');
  const loadIdx = getStageFrameIndex(stroke, 'LOAD');
  const swingIdx = getStageFrameIndex(stroke, 'FORWARD_SWING');
  const peakIdx = getStageFrameIndex(stroke, 'PEAK_PROXY');
  const followIdx = getStageFrameIndex(stroke, 'FOLLOW_THROUGH');
  const recoveryIdx = getStageFrameIndex(stroke, 'RECOVERY');

  const readyFrame = getFrame(frames, readyIdx);
  const loadFrame = getFrame(frames, loadIdx);
  const peakFrame = getFrame(frames, peakIdx);
  const followFrame = getFrame(frames, followIdx);

  // 计算各指标
  const kneeLoadAngleDeg = calcKneeLoadAngleDeg(loadFrame, handedness);
  const shoulderTurnProxyDeg = calcShoulderTurnProxyDeg(readyFrame, loadFrame);
  const hipTurnProxyDeg = calcHipTurnProxyDeg(readyFrame, loadFrame);
  const separationProxyDeg = calcSeparationProxyDeg(readyFrame, loadFrame);

  // 持续时间（通过帧时间戳计算）
  const loadDurationMs = durationBetweenStages(frames, stroke, 'READY', 'LOAD');
  const forwardSwingDurationMs = durationBetweenStages(frames, stroke, 'LOAD', 'PEAK_PROXY');
  const followThroughDurationMs = durationBetweenStages(frames, stroke, 'PEAK_PROXY', 'FOLLOW_THROUGH');
  const recoveryDurationMs = durationBetweenStages(frames, stroke, 'FOLLOW_THROUGH', 'RECOVERY');

  const wristPositionAtPeak = calcWristPositionAtPeak(peakFrame, handedness, shoulderWidth);
  const followThroughCompleteness = calcFollowThroughCompleteness(peakFrame, followFrame, shoulderWidth);

  // 新手补充指标
  const splitStepDetected =
    readyIdx !== null && loadIdx !== null
      ? calcSplitStepDetected(frames, readyIdx, loadIdx)
      : false;

  const headStabilityScore =
    readyIdx !== null && recoveryIdx !== null
      ? calcHeadStabilityScore(frames, readyIdx, recoveryIdx)
      : 0.5;

  const nonDominantHandDistance =
    swingIdx !== null && peakIdx !== null
      ? calcNonDominantHandDistance(frames, swingIdx, peakIdx, handedness, shoulderWidth)
      : 0;

  const kneeExtensionDeg = calcKneeExtensionDeg(loadFrame, peakFrame, handedness);
  const stanceWidthShoulderRatio = calcStanceWidthShoulderRatio(readyFrame, shoulderWidth);
  const followThroughFinishPosition = calcFollowThroughFinishPosition(followFrame, handedness, shoulderWidth);

  // 置信度：基于检测置信度和关节有效率
  const confidence = stroke.detectionConfidence;

  return {
    strokeId: stroke.id,
    confidence,
    kneeLoadAngleDeg: Math.round(kneeLoadAngleDeg * 10) / 10,
    shoulderTurnProxyDeg: Math.round(shoulderTurnProxyDeg * 10) / 10,
    hipTurnProxyDeg: Math.round(hipTurnProxyDeg * 10) / 10,
    separationProxyDeg: Math.round(separationProxyDeg * 10) / 10,
    loadDurationMs,
    forwardSwingDurationMs,
    followThroughDurationMs,
    recoveryDurationMs,
    wristPositionAtPeak,
    followThroughCompleteness,
    splitStepDetected,
    headStabilityScore,
    nonDominantHandDistance,
    kneeExtensionDeg,
    stanceWidthShoulderRatio,
    followThroughFinishPosition,
  };
}

/**
 * 计算肩宽（归一化坐标）
 * 从帧序列中取中位数，避免单帧抖动
 */
export function calculateShoulderWidth(frames: PoseFrame[]): number {
  const widths: number[] = [];
  for (const f of frames) {
    const ls = f.points.leftShoulder;
    const rs = f.points.rightShoulder;
    if (ls && rs) {
      widths.push(dist(ls, rs));
    }
  }
  if (widths.length === 0) return 0;
  const sorted = [...widths].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}
