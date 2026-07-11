import { z } from 'zod';

const WristPositionSchema = z.object({
  xShoulderWidths: z.number(),
  yShoulderWidths: z.number(),
});

const MetricSetSchema = z.object({
  strokeId: z.string(),
  confidence: z.number().min(0).max(1),
  kneeLoadAngleDeg: z.number(),
  shoulderTurnProxyDeg: z.number(),
  hipTurnProxyDeg: z.number(),
  separationProxyDeg: z.number(),
  loadDurationMs: z.number(),
  forwardSwingDurationMs: z.number(),
  followThroughDurationMs: z.number(),
  recoveryDurationMs: z.number(),
  wristPositionAtPeak: WristPositionSchema,
  followThroughCompleteness: z.number().min(0).max(1),
  // 新手补充指标（向后兼容：未提供时使用默认值）
  splitStepDetected: z.boolean().default(true),
  headStabilityScore: z.number().min(0).max(1).default(0.8),
  nonDominantHandDistance: z.number().default(0.15),
  kneeExtensionDeg: z.number().default(20),
  stanceWidthShoulderRatio: z.number().default(1.2),
  followThroughFinishPosition: WristPositionSchema.default({
    xShoulderWidths: 0.45,
    yShoulderWidths: -0.05,
  }),
});

const StrokeRepSchema = z.object({
  id: z.string(),
  startSec: z.number(),
  peakSec: z.number(),
  endSec: z.number(),
  detectionConfidence: z.number().min(0).max(1),
  userStatus: z.enum(['VALID', 'EXCLUDED', 'UNREVIEWED']),
  metrics: MetricSetSchema,
});

const QualitySchema = z.object({
  fps: z.number(),
  width: z.number(),
  height: z.number(),
  cameraStability: z.number().min(0).max(1),
  fullBodyVisibility: z.number().min(0).max(1),
  medianLandmarkConfidence: z.number().min(0).max(1),
  candidateStrokeCount: z.number(),
  passed: z.boolean(),
  warnings: z.array(z.string()),
});

const TrainingSessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  captureMode: z.enum(['REAR_OBLIQUE_45', 'SIDE_PROFILE']),
  videoUrl: z.string(),
  quality: QualitySchema,
  strokes: z.array(StrokeRepSchema),
});

const SessionMetricSummarySchema = z.object({
  sampleCount: z.number(),
  median: z.number(),
  q1: z.number(),
  q3: z.number(),
  confidence: z.number().min(0).max(1),
});

const EvidenceEntrySchema = z.object({
  metricId: z.string(),
  status: z.enum(['STABLE_IMPROVEMENT', 'POSSIBLE_IMPROVEMENT', 'NO_CLEAR_CHANGE', 'POSSIBLE_REGRESSION']),
  baseline: SessionMetricSummarySchema,
  current: SessionMetricSummarySchema,
  representativePairs: z.array(
    z.object({
      baselineStrokeId: z.string(),
      currentStrokeId: z.string(),
    })
  ),
  explanation: z.string(),
  caveat: z.string(),
});

const NextFocusSchema = z.object({
  title: z.string(),
  instruction: z.string(),
  metricId: z.string(),
});

const ComparisonDataSchema = z.object({
  baselineSessionId: z.string(),
  currentSessionId: z.string(),
  evidence: z.array(EvidenceEntrySchema),
  nextFocus: NextFocusSchema,
});

const PlayerSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  handedness: z.enum(['LEFT', 'RIGHT']),
});

export const RallyTraceDataSchema = z.object({
  player: PlayerSchema,
  sessions: z.array(TrainingSessionSchema).length(2),
  comparison: ComparisonDataSchema,
  schemaVersion: z.string(),
  demoNotice: z.string(),
});

export type RallyTraceData = z.infer<typeof RallyTraceDataSchema>;