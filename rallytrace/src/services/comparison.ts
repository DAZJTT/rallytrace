import type { TrainingSession } from '../data/types';
import { summarizeSessionMetrics, type SessionMetricsSummary } from './metrics';

export interface MetricComparison {
  metricId: string;
  label: string;
  baseline: SessionMetricsSummary[keyof SessionMetricsSummary];
  current: SessionMetricsSummary[keyof SessionMetricsSummary];
  change: number;
  changePercent: number;
  direction: 'improved' | 'regressed' | 'stable';
}

const METRIC_LABELS: Record<string, string> = {
  recoveryDurationMs: '回位时间',
  followThroughCompleteness: '随挥完整度',
  kneeLoadAngleDeg: '膝部加载角度',
  separationProxyDeg: '肩髋分离代理',
};

/** 比较两个 Session 的指标 */
export function compareSessionMetrics(
  baseline: TrainingSession,
  current: TrainingSession
): MetricComparison[] {
  const baseSummary = summarizeSessionMetrics(baseline.strokes);
  const currSummary = summarizeSessionMetrics(current.strokes);

  const keys = Object.keys(METRIC_LABELS) as (keyof SessionMetricsSummary)[];

  return keys.map((key) => {
    const base = baseSummary[key];
    const curr = currSummary[key];
    const change = curr.median - base.median;
    const changePercent = base.median !== 0 ? (change / Math.abs(base.median)) * 100 : 0;

    // 回位时间越低越好，其他越高越好
    const isRecovery = key === 'recoveryDurationMs';
    let direction: MetricComparison['direction'];
    if (Math.abs(changePercent) < 5) {
      direction = 'stable';
    } else if (isRecovery) {
      direction = change < 0 ? 'improved' : 'regressed';
    } else {
      direction = change > 0 ? 'improved' : 'regressed';
    }

    return {
      metricId: key,
      label: METRIC_LABELS[key],
      baseline: base,
      current: curr,
      change,
      changePercent,
      direction,
    };
  });
}