/* ===== 核心类型定义 ===== */

/** 击球状态 */
export type StrokeStatus = 'VALID' | 'EXCLUDED' | 'UNREVIEWED';

/** 拍摄模式 */
export type CaptureMode = 'REAR_OBLIQUE_45' | 'SIDE_PROFILE';

/** 击球指标 */
export interface MetricSet {
  strokeId: string;
  confidence: number;
  kneeLoadAngleDeg: number;
  shoulderTurnProxyDeg: number;
  hipTurnProxyDeg: number;
  separationProxyDeg: number;
  loadDurationMs: number;
  forwardSwingDurationMs: number;
  followThroughDurationMs: number;
  recoveryDurationMs: number;
  wristPositionAtPeak: {
    xShoulderWidths: number;
    yShoulderWidths: number;
  };
  followThroughCompleteness: number;
  // 新手补充指标
  splitStepDetected: boolean;
  headStabilityScore: number;
  nonDominantHandDistance: number;
  kneeExtensionDeg: number;
  stanceWidthShoulderRatio: number;
  followThroughFinishPosition: {
    xShoulderWidths: number;
    yShoulderWidths: number;
  };
}

/** 单次击球 */
export interface StrokeRep {
  id: string;
  startSec: number;
  peakSec: number;
  endSec: number;
  detectionConfidence: number;
  userStatus: StrokeStatus;
  metrics: MetricSet;
  /** 6 个阶段对应的帧索引（来自 DetectedStroke.stageFrames），用于精确切片分析 */
  stageFrameIndices?: Partial<Record<StageType, number>>;
}

/** 训练 Session */
export interface TrainingSession {
  id: string;
  title: string;
  date: string;
  captureMode: CaptureMode;
  videoUrl: string;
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
  strokes: StrokeRep[];
}

/** 证据状态 */
export type EvidenceStatus =
  | 'STABLE_IMPROVEMENT'
  | 'POSSIBLE_IMPROVEMENT'
  | 'NO_CLEAR_CHANGE'
  | 'POSSIBLE_REGRESSION';

/** 证据条目 */
export interface EvidenceEntry {
  metricId: string;
  status: EvidenceStatus;
  baseline: SessionMetricSummary;
  current: SessionMetricSummary;
  representativePairs: { baselineStrokeId: string; currentStrokeId: string }[];
  explanation: string;
  caveat: string;
}

/** Session 指标汇总 */
export interface SessionMetricSummary {
  sampleCount: number;
  median: number;
  q1: number;
  q3: number;
  confidence: number;
}

/** 训练重点 */
export interface NextFocus {
  title: string;
  instruction: string;
  metricId: string;
}

/** 对比数据 */
export interface ComparisonData {
  baselineSessionId: string;
  currentSessionId: string;
  evidence: EvidenceEntry[];
  nextFocus: NextFocus;
}

/** 球员信息 */
export interface Player {
  id: string;
  displayName: string;
  handedness: 'LEFT' | 'RIGHT';
}

/** 完整 Seed Data */
export interface RallyTraceData {
  player: Player;
  sessions: TrainingSession[];
  comparison: ComparisonData;
  schemaVersion: string;
  demoNotice: string;
}

/* ===== 姿态重放类型 ===== */

export type StageType = 'READY' | 'LOAD' | 'FORWARD_SWING' | 'PEAK_PROXY' | 'FOLLOW_THROUGH' | 'RECOVERY';

export type JointName =
  | 'head'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftWrist'
  | 'rightWrist'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee'
  | 'leftAnkle'
  | 'rightAnkle';

export interface PoseFrame {
  t: number;
  stage: StageType;
  points: Record<JointName, [number, number]>;
}

export interface PoseReplayData {
  schemaVersion: string;
  notice: string;
  jointOrder: JointName[];
  frames: PoseFrame[];
}

/* ===== 正手技术要点检查清单 ===== */

/** 要点所属阶段 */
export type CheckpointCategory =
  | 'PREPARATION'   // 准备/引拍阶段
  | 'LOADING'       // 加载/蓄力阶段
  | 'SWING'         // 向前挥拍阶段
  | 'CONTACT'       // 动作峰值代理点
  | 'FOLLOW_THROUGH'; // 随挥阶段

/** 要点状态 */
export type CheckpointStatus = 'GOOD' | 'ATTENTION' | 'NEEDS_WORK' | 'INSUFFICIENT_DATA';

/** 单个技术要点检查结果 */
export interface ForehandCheckpoint {
  id: string;
  name: string;
  category: CheckpointCategory;
  proxyLabel: string;
  value: number | null;
  unit: string;
  referenceRange: { min: number; max: number };
  status: CheckpointStatus;
  confidence: number;
  limitation: string;
  coachingTip: string;
}

/** 完整正手分析结果 */
export interface ForehandAnalysisResult {
  strokeId: string;
  checkpoints: ForehandCheckpoint[];
  overallConfidence: number;
  notice: string;
}