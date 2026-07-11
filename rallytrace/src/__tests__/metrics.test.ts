import { describe, it, expect } from 'vitest';
import {
  calculateMedian,
  calculateInterquartileRange,
  getValidStrokes,
  summarizeSessionMetrics,
} from '../services/metrics';
import type { StrokeRep } from '../data/types';

function makeStroke(overrides: Partial<StrokeRep> = {}): StrokeRep {
  return {
    id: 's01',
    startSec: 0,
    peakSec: 0.5,
    endSec: 1.0,
    detectionConfidence: 0.85,
    userStatus: 'VALID',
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
    ...overrides,
  };
}

describe('calculateMedian', () => {
  it('空数组返回 0', () => {
    expect(calculateMedian([])).toBe(0);
  });

  it('奇数个元素返回中间值', () => {
    expect(calculateMedian([1, 3, 2])).toBe(2);
  });

  it('偶数个元素返回中间两个的平均值', () => {
    expect(calculateMedian([1, 2, 3, 4])).toBe(2.5);
  });

  it('单个元素返回自身', () => {
    expect(calculateMedian([42])).toBe(42);
  });
});

describe('calculateInterquartileRange', () => {
  it('空数组返回全零', () => {
    const result = calculateInterquartileRange([]);
    expect(result).toEqual({ q1: 0, median: 0, q3: 0 });
  });

  it('正常数据计算四分位范围', () => {
    const result = calculateInterquartileRange([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(result.median).toBe(4.5);
    expect(result.q1).toBeLessThan(result.median);
    expect(result.q3).toBeGreaterThan(result.median);
  });
});

describe('getValidStrokes', () => {
  it('过滤出 VALID 状态的击球', () => {
    const strokes = [
      makeStroke({ id: '1', userStatus: 'VALID' }),
      makeStroke({ id: '2', userStatus: 'EXCLUDED' }),
      makeStroke({ id: '3', userStatus: 'VALID' }),
      makeStroke({ id: '4', userStatus: 'UNREVIEWED' }),
    ];
    const valid = getValidStrokes(strokes);
    expect(valid).toHaveLength(2);
    expect(valid.map((s) => s.id)).toEqual(['1', '3']);
  });

  it('全部被排除时返回空数组', () => {
    const strokes = [
      makeStroke({ id: '1', userStatus: 'EXCLUDED' }),
      makeStroke({ id: '2', userStatus: 'EXCLUDED' }),
    ];
    expect(getValidStrokes(strokes)).toHaveLength(0);
  });
});

describe('summarizeSessionMetrics', () => {
  it('汇总有效击球的四项指标', () => {
    const strokes = [
      makeStroke({
        id: '1',
        userStatus: 'VALID',
        metrics: {
          ...makeStroke().metrics,
          recoveryDurationMs: 700,
          followThroughCompleteness: 0.7,
          kneeLoadAngleDeg: 75,
          separationProxyDeg: 12,
        },
      }),
      makeStroke({
        id: '2',
        userStatus: 'EXCLUDED',
        metrics: {
          ...makeStroke().metrics,
          recoveryDurationMs: 999,
          followThroughCompleteness: 0.1,
          kneeLoadAngleDeg: 999,
          separationProxyDeg: 99,
        },
      }),
      makeStroke({
        id: '3',
        userStatus: 'VALID',
        metrics: {
          ...makeStroke().metrics,
          recoveryDurationMs: 720,
          followThroughCompleteness: 0.75,
          kneeLoadAngleDeg: 78,
          separationProxyDeg: 14,
        },
      }),
    ];

    const summary = summarizeSessionMetrics(strokes);

    expect(summary.recoveryDurationMs.sampleCount).toBe(2);
    expect(summary.recoveryDurationMs.median).toBe(710);
    expect(summary.followThroughCompleteness.sampleCount).toBe(2);
    expect(summary.kneeLoadAngleDeg.sampleCount).toBe(2);
    expect(summary.separationProxyDeg.sampleCount).toBe(2);

    // 排除的击球不影响汇总
    expect(summary.recoveryDurationMs.median).not.toBe(999);
  });
});