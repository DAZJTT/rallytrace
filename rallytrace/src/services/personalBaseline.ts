/**
 * 个人基线校准服务
 *
 * 用用户的个人基线（前 N 次训练的中位数 + IQR）替代通用 referenceRange，
 * 将"是否达标"转变为"是否偏离个人常态"。
 *
 * 核心理念：
 * - 产品规格强调"只做个人纵向比较"
 * - 通用 referenceRange 是逻辑矛盾（统一标准 vs 个人比较）
 * - 至少 3 次训练后，个人基线稳定，通用参考范围仅作辅助
 */
import type { StrokeRep, MetricSet, ForehandCheckpoint } from '../data/types';
import { calculateInterquartileRange } from './metrics';

/** 个人基线条目 */
export interface PersonalBaselineEntry {
  /** 指标 ID（对应 checkpoint.id） */
  checkpointId: string;
  /** 个人中位数 */
  personalMedian: number;
  /** 个人 Q1 */
  personalQ1: number;
  /** 个人 Q3 */
  personalQ3: number;
  /** 个人 IQR */
  personalIQR: number;
  /** 样本数 */
  sampleCount: number;
  /** 基线是否已稳定（至少 3 次训练） */
  stable: boolean;
}

/** 个人基线集合 */
export interface PersonalBaseline {
  /** 基线条目（按 checkpointId 索引） */
  entries: Record<string, PersonalBaselineEntry>;
  /** 训练次数 */
  sessionCount: number;
  /** 基线是否整体可用 */
  available: boolean;
}

/** 基线状态判定（替代 determineStatus 的个人化版本） */
export type BaselineStatus = 'STABLE' | 'DEVIATED_UP' | 'DEVIATED_DOWN' | 'INSUFFICIENT_BASELINE';

/**
 * 从多次训练的 checkpoints 中构建个人基线
 *
 * @param allCheckpoints 所有训练中所有击球的 checkpoint 列表，按 checkpointId 分组
 * @param sessionCount 训练次数
 * @returns 个人基线集合
 */
export function buildPersonalBaseline(
  checkpointsByStroke: ForehandCheckpoint[][],
  sessionCount: number
): PersonalBaseline {
  // 按 checkpointId 分组收集所有值
  const grouped: Record<string, number[]> = {};

  for (const checkpoints of checkpointsByStroke) {
    for (const cp of checkpoints) {
      if (cp.value !== null && typeof cp.value === 'number') {
        if (!grouped[cp.id]) grouped[cp.id] = [];
        grouped[cp.id].push(cp.value);
      }
    }
  }

  const entries: Record<string, PersonalBaselineEntry> = {};
  const stable = sessionCount >= 3;

  for (const [id, values] of Object.entries(grouped)) {
    if (values.length < 3) continue; // 至少 3 个样本
    const { q1, median, q3 } = calculateInterquartileRange(values);
    entries[id] = {
      checkpointId: id,
      personalMedian: Math.round(median * 1000) / 1000,
      personalQ1: Math.round(q1 * 1000) / 1000,
      personalQ3: Math.round(q3 * 1000) / 1000,
      personalIQR: Math.round((q3 - q1) * 1000) / 1000,
      sampleCount: values.length,
      stable,
    };
  }

  return {
    entries,
    sessionCount,
    available: Object.keys(entries).length > 0,
  };
}

/**
 * 基于个人基线判定状态
 *
 * 判定规则：
 * - 基线不足 → INSUFFICIENT_BASELINE
 * - 当前值在 [Q1 - 1.5*IQR, Q3 + 1.5*IQR] 范围内 → STABLE
 * - 当前值 > Q3 + 1.5*IQR → DEVIATED_UP
 * - 当前值 < Q1 - 1.5*IQR → DEVIATED_DOWN
 *
 * @param value 当前值
 * @param baseline 个人基线条目
 */
export function judgeByBaseline(
  value: number | null,
  baseline: PersonalBaselineEntry | undefined
): { status: BaselineStatus; deviation: number } {
  if (value === null || !baseline) {
    return { status: 'INSUFFICIENT_BASELINE', deviation: 0 };
  }

  const lowerBound = baseline.personalQ1 - 1.5 * baseline.personalIQR;
  const upperBound = baseline.personalQ3 + 1.5 * baseline.personalIQR;

  if (value < lowerBound) {
    return { status: 'DEVIATED_DOWN', deviation: Math.round((lowerBound - value) * 100) / 100 };
  }
  if (value > upperBound) {
    return { status: 'DEVIATED_UP', deviation: Math.round((value - upperBound) * 100) / 100 };
  }
  return { status: 'STABLE', deviation: 0 };
}

/**
 * 为 checkpoint 列表附加个人基线判定信息
 *
 * 返回的每个 checkpoint 增加：
 * - baselineStatus: 基线状态
 * - baselineDeviation: 偏离量
 * - baselineLabel: 人类可读标签（如"偏离你的常态 +0.15"）
 */
export function annotateWithBaseline(
  checkpoints: ForehandCheckpoint[],
  baseline: PersonalBaseline
): Array<ForehandCheckpoint & {
  baselineStatus: BaselineStatus;
  baselineDeviation: number;
  baselineLabel: string;
}> {
  return checkpoints.map((cp) => {
    const entry = baseline.entries[cp.id];
    const { status, deviation } = judgeByBaseline(cp.value, entry);

    let label: string;
    if (status === 'INSUFFICIENT_BASELINE') {
      label = '基线数据不足';
    } else if (status === 'STABLE') {
      label = '符合你的常态';
    } else if (status === 'DEVIATED_UP') {
      label = `偏离常态 +${deviation}${cp.unit}`;
    } else {
      label = `偏离常态 -${deviation}${cp.unit}`;
    }

    return {
      ...cp,
      baselineStatus: status,
      baselineDeviation: deviation,
      baselineLabel: label,
    };
  });
}

/**
 * 从多次训练的 stroke metrics 构建基线（简化版，不依赖 checkpoints）
 *
 * 用于在没有完整 forehandAnalysis 的情况下快速建立基线。
 */
export function buildBaselineFromStrokes(
  strokesBySession: StrokeRep[][],
  metricExtractor: (m: MetricSet) => number
): { median: number; q1: number; q3: number; sampleCount: number; stable: boolean } | null {
  const allValues: number[] = [];
  for (const strokes of strokesBySession) {
    for (const stroke of strokes) {
      if (stroke.userStatus === 'VALID') {
        allValues.push(metricExtractor(stroke.metrics));
      }
    }
  }

  if (allValues.length < 3) return null;

  const { q1, median, q3 } = calculateInterquartileRange(allValues);
  return {
    median: Math.round(median * 100) / 100,
    q1: Math.round(q1 * 100) / 100,
    q3: Math.round(q3 * 100) / 100,
    sampleCount: allValues.length,
    stable: strokesBySession.length >= 3,
  };
}
