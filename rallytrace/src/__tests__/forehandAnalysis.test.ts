import { describe, it, expect } from 'vitest';
import { analyzeForehand, summarizeCheckpoints, compareCheckpoints } from '../services/forehandAnalysis';
import type { MetricSet, PoseFrame } from '../data/types';

// 测试用姿态帧
const mockFrames: PoseFrame[] = [
  {
    t: 0,
    stage: 'READY',
    points: {
      head: [0.5, 0.2],
      leftShoulder: [0.4, 0.3], rightShoulder: [0.6, 0.3],
      leftElbow: [0.35, 0.45], rightElbow: [0.65, 0.45],
      leftWrist: [0.3, 0.6], rightWrist: [0.7, 0.6],
      leftHip: [0.42, 0.55], rightHip: [0.58, 0.55],
      leftKnee: [0.42, 0.75], rightKnee: [0.58, 0.75],
      leftAnkle: [0.42, 0.95], rightAnkle: [0.58, 0.95],
    },
  },
  {
    t: 300,
    stage: 'LOAD',
    points: {
      head: [0.48, 0.2],
      leftShoulder: [0.42, 0.3], rightShoulder: [0.58, 0.3],
      leftElbow: [0.38, 0.45], rightElbow: [0.62, 0.45],
      leftWrist: [0.35, 0.5], rightWrist: [0.65, 0.5],
      leftHip: [0.44, 0.55], rightHip: [0.56, 0.55],
      leftKnee: [0.42, 0.78], rightKnee: [0.58, 0.72],
      leftAnkle: [0.42, 0.95], rightAnkle: [0.58, 0.95],
    },
  },
  {
    t: 600,
    stage: 'FORWARD_SWING',
    points: {
      head: [0.5, 0.2],
      leftShoulder: [0.4, 0.3], rightShoulder: [0.6, 0.3],
      leftElbow: [0.35, 0.45], rightElbow: [0.68, 0.42],
      leftWrist: [0.3, 0.6], rightWrist: [0.75, 0.55],
      leftHip: [0.42, 0.55], rightHip: [0.58, 0.55],
      leftKnee: [0.42, 0.75], rightKnee: [0.58, 0.75],
      leftAnkle: [0.42, 0.95], rightAnkle: [0.58, 0.95],
    },
  },
  {
    t: 800,
    stage: 'PEAK_PROXY',
    points: {
      head: [0.5, 0.2],
      leftShoulder: [0.4, 0.3], rightShoulder: [0.6, 0.3],
      leftElbow: [0.35, 0.45], rightElbow: [0.7, 0.4],
      leftWrist: [0.3, 0.6], rightWrist: [0.8, 0.25],
      leftHip: [0.44, 0.55], rightHip: [0.56, 0.55],
      leftKnee: [0.42, 0.75], rightKnee: [0.58, 0.75],
      leftAnkle: [0.42, 0.95], rightAnkle: [0.58, 0.95],
    },
  },
  {
    t: 1000,
    stage: 'FOLLOW_THROUGH',
    points: {
      head: [0.5, 0.2],
      leftShoulder: [0.4, 0.3], rightShoulder: [0.6, 0.3],
      leftElbow: [0.35, 0.45], rightElbow: [0.7, 0.38],
      leftWrist: [0.3, 0.6], rightWrist: [0.78, 0.2],
      leftHip: [0.42, 0.55], rightHip: [0.58, 0.55],
      leftKnee: [0.42, 0.75], rightKnee: [0.58, 0.75],
      leftAnkle: [0.42, 0.95], rightAnkle: [0.58, 0.95],
    },
  },
  {
    t: 1200,
    stage: 'RECOVERY',
    points: {
      head: [0.5, 0.2],
      leftShoulder: [0.4, 0.3], rightShoulder: [0.6, 0.3],
      leftElbow: [0.35, 0.45], rightElbow: [0.65, 0.45],
      leftWrist: [0.3, 0.6], rightWrist: [0.7, 0.6],
      leftHip: [0.42, 0.55], rightHip: [0.58, 0.55],
      leftKnee: [0.42, 0.75], rightKnee: [0.58, 0.75],
      leftAnkle: [0.42, 0.95], rightAnkle: [0.58, 0.95],
    },
  },
];

const mockMetrics: MetricSet = {
  strokeId: 'test-001',
  confidence: 0.85,
  kneeLoadAngleDeg: 35,
  shoulderTurnProxyDeg: 30,
  hipTurnProxyDeg: 25,
  separationProxyDeg: 28,
  loadDurationMs: 400,
  forwardSwingDurationMs: 200,
  followThroughDurationMs: 300,
  recoveryDurationMs: 650,
  wristPositionAtPeak: {
    xShoulderWidths: 0.7,
    yShoulderWidths: -0.05,
  },
  followThroughCompleteness: 0.82,
  splitStepDetected: true,
  headStabilityScore: 0.8,
  nonDominantHandDistance: 0.3,
  kneeExtensionDeg: 15,
  stanceWidthShoulderRatio: 1.2,
  followThroughFinishPosition: { xShoulderWidths: 0.4, yShoulderWidths: 0.1 },
};

describe('forehandAnalysis', () => {
  describe('analyzeForehand', () => {
    it('应返回 16 个技术要点', () => {
      const result = analyzeForehand('test-001', mockMetrics, mockFrames);
      expect(result.checkpoints).toHaveLength(16);
    });

    it('每个要点应有完整的字段', () => {
      const result = analyzeForehand('test-001', mockMetrics, mockFrames);
      for (const cp of result.checkpoints) {
        expect(cp.id).toBeDefined();
        expect(cp.name).toBeDefined();
        expect(cp.category).toBeDefined();
        expect(cp.proxyLabel).toBeDefined();
        expect(cp.unit).toBeDefined();
        expect(cp.referenceRange).toBeDefined();
        expect(cp.status).toBeDefined();
        expect(cp.confidence).toBeGreaterThanOrEqual(0);
        expect(cp.confidence).toBeLessThanOrEqual(1);
        expect(cp.limitation).toBeDefined();
        expect(cp.coachingTip).toBeDefined();
      }
    });

    it('应包含所有 16 个要点 id', () => {
      const result = analyzeForehand('test-001', mockMetrics, mockFrames);
      const ids = result.checkpoints.map((c) => c.id);
      expect(ids).toContain('hipRotation');
      expect(ids).toContain('elbowLead');
      expect(ids).toContain('weightTransfer');
      expect(ids).toContain('wristLayback');
      expect(ids).toContain('trunkRotation');
      expect(ids).toContain('armNotPinned');
      expect(ids).toContain('shoulderNotOpen');
      expect(ids).toContain('contactPoint');
      expect(ids).toContain('racketHeadLag');
      expect(ids).toContain('racketHeadDrop');
      // 新手补充指标
      expect(ids).toContain('splitStep');
      expect(ids).toContain('headStability');
      expect(ids).toContain('nonDominantHandSync');
      expect(ids).toContain('kneeExtension');
      expect(ids).toContain('stanceWidth');
      expect(ids).toContain('followThroughFinish');
    });

    it('低置信度指标应标记为 INSUFFICIENT_DATA 或 ATTENTION', () => {
      const lowConfidenceMetrics = { ...mockMetrics, confidence: 0.4 };
      const result = analyzeForehand('test-001', lowConfidenceMetrics, mockFrames);
      const insufficientCount = result.checkpoints.filter(
        (c) => c.status === 'INSUFFICIENT_DATA'
      ).length;
      expect(insufficientCount).toBeGreaterThan(0);
    });

    it('高置信度数据应有正常状态判定', () => {
      const result = analyzeForehand('test-001', mockMetrics, mockFrames);
      const validStatuses = result.checkpoints.filter(
        (c) => c.status !== 'INSUFFICIENT_DATA'
      );
      expect(validStatuses.length).toBeGreaterThan(0);
    });

    it('overallConfidence 应在 0-1 之间', () => {
      const result = analyzeForehand('test-001', mockMetrics, mockFrames);
      expect(result.overallConfidence).toBeGreaterThanOrEqual(0);
      expect(result.overallConfidence).toBeLessThanOrEqual(1);
    });
  });

  describe('summarizeCheckpoints', () => {
    it('应正确统计各状态数量', () => {
      const result = analyzeForehand('test-001', mockMetrics, mockFrames);
      const summary = summarizeCheckpoints(result.checkpoints);
      const total =
        summary.good +
        summary.attention +
        summary.needsWork +
        summary.insufficient;
      expect(total).toBe(16);
    });
  });

  describe('compareCheckpoints', () => {
    it('应返回 16 个对比结果', () => {
      const baseline = analyzeForehand('baseline-001', mockMetrics, mockFrames);
      const current = analyzeForehand('current-001', mockMetrics, mockFrames);
      const comparison = compareCheckpoints(baseline, current);

      expect(comparison).toHaveLength(16);
      for (const cp of comparison) {
        expect(cp.checkpointId).toBeDefined();
        expect(cp.name).toBeDefined();
        expect(cp.baselineStatus).toBeDefined();
        expect(cp.currentStatus).toBeDefined();
        expect(typeof cp.improved).toBe('boolean');
      }
    });

    it('相同数据对比时 improved 应全为 false', () => {
      const baseline = analyzeForehand('baseline-001', mockMetrics, mockFrames);
      const current = analyzeForehand('current-001', mockMetrics, mockFrames);
      const comparison = compareCheckpoints(baseline, current);

      const improvedCount = comparison.filter((c) => c.improved).length;
      expect(improvedCount).toBe(0);
    });
  });
});