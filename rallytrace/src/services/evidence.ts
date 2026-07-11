import type { StrokeRep, TrainingSession } from '../data/types';
import { getValidStrokes } from './metrics';

export interface EvidencePair {
  metricId: string;
  baselineStroke: StrokeRep;
  currentStroke: StrokeRep;
  score: number;
}

/** 按指标差异排名证据对 */
export function rankEvidencePairs(
  baseline: TrainingSession,
  current: TrainingSession,
  metricId: string
): EvidencePair[] {
  const baseStrokes = getValidStrokes(baseline.strokes);
  const currStrokes = getValidStrokes(current.strokes);

  const getMetricValue = (s: StrokeRep, id: string): number => {
    const m = s.metrics as unknown as Record<string, unknown>;
    return typeof m[id] === 'number' ? (m[id] as number) : 0;
  };

  const pairs: EvidencePair[] = [];

  for (const bs of baseStrokes) {
    for (const cs of currStrokes) {
      const bVal = getMetricValue(bs, metricId);
      const cVal = getMetricValue(cs, metricId);

      // 回位时间越低越好，差异取绝对值
      const score = Math.abs(cVal - bVal);
      pairs.push({
        metricId,
        baselineStroke: bs,
        currentStroke: cs,
        score,
      });
    }
  }

  // 按差异绝对值降序排列
  pairs.sort((a, b) => b.score - a.score);
  return pairs;
}