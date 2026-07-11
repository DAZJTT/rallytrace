import type { TrainingSession } from '../data/types';
import { summarizeSessionMetrics } from './metrics';

export interface TrainingFocus {
  title: string;
  instruction: string;
  metricId: string;
  reason: string;
}

/** 使用确定性规则选择下一次训练重点 */
export function selectNextTrainingFocus(
  baseline: TrainingSession,
  current: TrainingSession
): TrainingFocus {
  const base = summarizeSessionMetrics(baseline.strokes);
  const curr = summarizeSessionMetrics(current.strokes);

  // 优先级：回位时间 > 随挥完整度 > 膝部加载 > 肩髋分离
  const priorityOrder: { key: keyof typeof base; label: string; unit: string; lowerIsBetter: boolean }[] = [
    { key: 'recoveryDurationMs', label: '回位时间', unit: 'ms', lowerIsBetter: true },
    { key: 'followThroughCompleteness', label: '随挥完整度', unit: '', lowerIsBetter: false },
    { key: 'kneeLoadAngleDeg', label: '膝部加载角度', unit: '°', lowerIsBetter: false },
    { key: 'separationProxyDeg', label: '肩髋分离', unit: '°', lowerIsBetter: false },
  ];

  for (const { key, label, lowerIsBetter } of priorityOrder) {
    const b = base[key];
    const c = curr[key];
    const change = c.median - b.median;
    const changePercent = b.median !== 0 ? (change / Math.abs(b.median)) * 100 : 0;

    const needsImprovement = lowerIsBetter
      ? changePercent > -5 // 还没改善或改善不明显
      : changePercent < 5;  // 还没改善或改善不明显

    if (needsImprovement) {
      const targetValue = lowerIsBetter
        ? Math.round(c.median * 0.9)
        : Math.round(c.median * 1.1);

      return {
        title: `继续聚焦${label}`,
        instruction: `下次保持同一机位，在 ${Math.max(6, c.sampleCount)} 次正手中，尝试将${label}${lowerIsBetter ? '降至' : '提升至'}约 ${targetValue}${lowerIsBetter ? 'ms' : ''}。`,
        metricId: key,
        reason: `${label}尚未达到稳定改善阈值（当前变化 ${changePercent > 0 ? '+' : ''}${changePercent.toFixed(1)}%）。`,
      };
    }
  }

  // 全部改善，选择最优继续巩固
  return {
    title: '巩固整体动作稳定性',
    instruction: '所有指标均显示改善趋势，继续保持当前训练节奏，维持相同机位复测。',
    metricId: 'recoveryDurationMs',
    reason: '四项指标均达到改善阈值，建议巩固当前水平。',
  };
}