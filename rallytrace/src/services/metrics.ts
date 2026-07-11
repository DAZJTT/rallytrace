import type { StrokeRep, MetricSet } from '../data/types';

/** 获取有效击球 */
export function getValidStrokes(strokes: StrokeRep[]): StrokeRep[] {
  return strokes.filter((s) => s.userStatus === 'VALID');
}

/** 计算中位数 */
export function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** 计算四分位范围 */
export function calculateInterquartileRange(values: number[]): {
  q1: number;
  median: number;
  q3: number;
} {
  if (values.length === 0) return { q1: 0, median: 0, q3: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const median = calculateMedian(sorted);

  const lowerHalf = sorted.filter((v) => v < median);
  const upperHalf = sorted.filter((v) => v > median);

  // 如果数据对称，平分
  if (lowerHalf.length === 0 && upperHalf.length === 0) {
    return { q1: median, median, q3: median };
  }

  const q1 = calculateMedian(lowerHalf.length > 0 ? lowerHalf : [median]);
  const q3 = calculateMedian(upperHalf.length > 0 ? upperHalf : [median]);

  return { q1, median, q3 };
}

export interface SessionMetricsSummary {
  recoveryDurationMs: { median: number; q1: number; q3: number; sampleCount: number; confidence: number };
  followThroughCompleteness: { median: number; q1: number; q3: number; sampleCount: number; confidence: number };
  kneeLoadAngleDeg: { median: number; q1: number; q3: number; sampleCount: number; confidence: number };
  separationProxyDeg: { median: number; q1: number; q3: number; sampleCount: number; confidence: number };
}

/** 汇总 Session 指标 */
export function summarizeSessionMetrics(strokes: StrokeRep[]): SessionMetricsSummary {
  const valid = getValidStrokes(strokes);

  const extract = (fn: (m: MetricSet) => number) => valid.map((s) => fn(s.metrics));
  const avgConf = (fn: (m: MetricSet) => number) =>
    valid.length > 0
      ? valid.reduce((sum, s) => sum + fn(s.metrics), 0) / valid.length
      : 0;

  const summary = (values: number[], conf: number) => {
    const { q1, median, q3 } = calculateInterquartileRange(values);
    return { median, q1, q3, sampleCount: values.length, confidence: Math.round(conf * 100) / 100 };
  };

  return {
    recoveryDurationMs: summary(extract((m) => m.recoveryDurationMs), avgConf((m) => m.confidence)),
    followThroughCompleteness: summary(extract((m) => m.followThroughCompleteness), avgConf((m) => m.confidence)),
    kneeLoadAngleDeg: summary(extract((m) => m.kneeLoadAngleDeg), avgConf((m) => m.confidence)),
    separationProxyDeg: summary(extract((m) => m.separationProxyDeg), avgConf((m) => m.confidence)),
  };
}