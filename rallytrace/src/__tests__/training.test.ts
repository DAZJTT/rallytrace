import { describe, it, expect } from 'vitest';
import { selectNextTrainingFocus } from '../services/training';
import type { TrainingSession } from '../data/types';

function makeSession(overrides: Partial<TrainingSession> = {}): TrainingSession {
  const defaultStroke = {
    id: 's01',
    startSec: 0,
    peakSec: 0.5,
    endSec: 1.0,
    detectionConfidence: 0.85,
    userStatus: 'VALID' as const,
    metrics: {
      strokeId: 's01',
      confidence: 0.85,
      kneeLoadAngleDeg: 75,
      shoulderTurnProxyDeg: 18,
      hipTurnProxyDeg: 8,
      separationProxyDeg: 12,
      loadDurationMs: 420,
      forwardSwingDurationMs: 360,
      followThroughDurationMs: 520,
      recoveryDurationMs: 700,
      wristPositionAtPeak: { xShoulderWidths: 0.6, yShoulderWidths: -0.18 },
      followThroughCompleteness: 0.72,
      splitStepDetected: false,
      headStabilityScore: 0.75,
      nonDominantHandDistance: 0.25,
      kneeExtensionDeg: 12,
      stanceWidthShoulderRatio: 1.1,
      followThroughFinishPosition: { xShoulderWidths: 0.35, yShoulderWidths: 0.05 },
    },
  };

  return {
    id: 'session-1',
    title: '测试 Session',
    date: '2026-07-01',
    captureMode: 'REAR_OBLIQUE_45',
    videoUrl: '/demo/test.mp4',
    quality: {
      fps: 30,
      width: 1280,
      height: 720,
      cameraStability: 0.9,
      fullBodyVisibility: 0.9,
      medianLandmarkConfidence: 0.85,
      candidateStrokeCount: 8,
      passed: true,
      warnings: [],
    },
    strokes: Array.from({ length: 8 }, (_, i) => ({
      ...defaultStroke,
      id: `s${String(i + 1).padStart(2, '0')}`,
      metrics: { ...defaultStroke.metrics, strokeId: `s${String(i + 1).padStart(2, '0')}` },
    })),
    ...overrides,
  };
}

describe('selectNextTrainingFocus', () => {
  it('返回训练重点对象', () => {
    const baseline = makeSession();
    const current = makeSession({ id: 'session-2' });

    const focus = selectNextTrainingFocus(baseline, current);
    expect(focus).toHaveProperty('title');
    expect(focus).toHaveProperty('instruction');
    expect(focus).toHaveProperty('metricId');
    expect(focus).toHaveProperty('reason');
  });

  it('当回位时间无明显改善时优先聚焦回位时间', () => {
    const baseline = makeSession();
    const current = makeSession({ id: 'session-2' });

    const focus = selectNextTrainingFocus(baseline, current);
    expect(focus.metricId).toBe('recoveryDurationMs');
  });

  it('当回位时间明显改善时聚焦随挥完整度', () => {
    const baseline = makeSession();
    const current = makeSession({
      id: 'session-2',
      strokes: Array.from({ length: 8 }, (_, i) => ({
        id: `s${String(i + 1).padStart(2, '0')}`,
        startSec: 0,
        peakSec: 0.5,
        endSec: 1.0,
        detectionConfidence: 0.85,
        userStatus: 'VALID' as const,
        metrics: {
          strokeId: `s${String(i + 1).padStart(2, '0')}`,
          confidence: 0.85,
          kneeLoadAngleDeg: 75,
          shoulderTurnProxyDeg: 18,
          hipTurnProxyDeg: 8,
          separationProxyDeg: 12,
          loadDurationMs: 420,
          forwardSwingDurationMs: 360,
          followThroughDurationMs: 520,
          recoveryDurationMs: 400, // 大幅改善
          wristPositionAtPeak: { xShoulderWidths: 0.6, yShoulderWidths: -0.18 },
          followThroughCompleteness: 0.72,
          splitStepDetected: false,
          headStabilityScore: 0.75,
          nonDominantHandDistance: 0.25,
          kneeExtensionDeg: 12,
          stanceWidthShoulderRatio: 1.1,
          followThroughFinishPosition: { xShoulderWidths: 0.35, yShoulderWidths: 0.05 },
        },
      })),
    });

    const focus = selectNextTrainingFocus(baseline, current);
    // 回位时间改善后，关注随挥完整度
    expect(focus.metricId).toBe('followThroughCompleteness');
  });
});