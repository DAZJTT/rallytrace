/**
 * 击球一致性热力图
 *
 * 展示同一 session 内每次击球的各项指标分布，用颜色编码一致性。
 * 新手核心痛点不是"角度不对"而是"每次都不一样"。
 *
 * 颜色编码：
 * - 绿色 = 稳定（变异系数小）
 * - 黄色 = 波动
 * - 红色 = 离散大
 */
import type { StrokeRep, MetricSet } from '../../data/types';
import './ConsistencyHeatmap.css';

interface MetricConfig {
  metricId: string;
  label: string;
  unit: string;
  extract: (m: MetricSet) => number;
}

const HEATMAP_METRICS: MetricConfig[] = [
  { metricId: 'recoveryDurationMs', label: '回位时间', unit: 'ms', extract: (m) => m.recoveryDurationMs },
  { metricId: 'followThroughCompleteness', label: '随挥完整度', unit: '', extract: (m) => m.followThroughCompleteness },
  { metricId: 'kneeLoadAngleDeg', label: '膝部加载', unit: '°', extract: (m) => m.kneeLoadAngleDeg },
  { metricId: 'separationProxyDeg', label: '肩髋分离', unit: '°', extract: (m) => m.separationProxyDeg },
  { metricId: 'shoulderTurnProxyDeg', label: '肩部转体', unit: '°', extract: (m) => m.shoulderTurnProxyDeg },
  { metricId: 'hipTurnProxyDeg', label: '髋部转体', unit: '°', extract: (m) => m.hipTurnProxyDeg },
  { metricId: 'forwardSwingDurationMs', label: '挥拍时长', unit: 'ms', extract: (m) => m.forwardSwingDurationMs },
  { metricId: 'headStabilityScore', label: '头稳定性', unit: '', extract: (m) => m.headStabilityScore },
];

/** 计算变异系数（CV = 标准差 / 均值） */
function calcCV(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return 0;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  const std = Math.sqrt(variance);
  return std / Math.abs(mean);
}

/** 根据 CV 返回一致性等级和颜色 */
function getConsistencyLevel(cv: number): { level: 'stable' | 'fluctuating' | 'unstable'; color: string; label: string } {
  if (cv < 0.1) return { level: 'stable', color: 'var(--status-success)', label: '稳定' };
  if (cv < 0.2) return { level: 'fluctuating', color: 'var(--status-warning)', label: '波动' };
  return { level: 'unstable', color: 'var(--status-danger)', label: '离散' };
}

interface ConsistencyHeatmapProps {
  strokes: StrokeRep[];
  selectedStrokeId: string | null;
  onSelectStroke: (strokeId: string) => void;
}

export function ConsistencyHeatmap({ strokes, selectedStrokeId, onSelectStroke }: ConsistencyHeatmapProps) {
  const validStrokes = strokes.filter((s) => s.userStatus === 'VALID');

  if (validStrokes.length < 2) {
    return (
      <div className="consistency-heatmap">
        <div className="ch-header">
          <span className="ch-title">一致性热力图</span>
        </div>
        <div className="ch-empty">需要至少 2 次有效击球才能计算一致性</div>
      </div>
    );
  }

  // 为每个指标计算每stroke的值和整体一致性
  const metricData = HEATMAP_METRICS.map((config) => {
    const strokeValues = validStrokes.map((s) => ({
      strokeId: s.id,
      strokeIndex: strokes.indexOf(s),
      value: config.extract(s.metrics),
    }));
    const allValues = strokeValues.map((v) => v.value);
    const cv = calcCV(allValues);
    const consistency = getConsistencyLevel(cv);
    return { config, strokeValues, cv, consistency };
  });

  // 按一致性排序（最差的在前）
  const sortedMetrics = [...metricData].sort((a, b) => b.cv - a.cv);

  // 计算每次击球的综合一致性分数（所有指标 CV 的均值）
  const strokeConsistency = validStrokes.map((stroke) => {
    const values = HEATMAP_METRICS.map((c) => c.extract(stroke.metrics));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    const std = Math.sqrt(variance);
    // 归一化：1 - CV（越大越好）
    const cv = mean !== 0 ? std / Math.abs(mean) : 0;
    return { strokeId: stroke.id, score: Math.max(0, 1 - cv) };
  });

  // 找最稳定和最离散的击球
  const sorted = [...strokeConsistency].sort((a, b) => b.score - a.score);
  const mostStable = sorted[0];
  const mostUnstable = sorted[sorted.length - 1];

  // 击球 ID → 中文序号映射（第1拍、第2拍...）
  const strokeIndexMap = new Map<string, number>();
  validStrokes.forEach((s, i) => strokeIndexMap.set(s.id, i + 1));
  const getStrokeLabel = (id: string) => `第${strokeIndexMap.get(id) ?? '?'}拍`;

  // 为每个单元格计算颜色（值偏离中位数的程度）
  const getCellColor = (value: number, allValues: number[]) => {
    const sorted = [...allValues].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const deviation = Math.abs(value - median) / (Math.abs(median) || 1);
    if (deviation < 0.05) return 'var(--status-success-bg)';
    if (deviation < 0.15) return 'var(--status-warning-bg)';
    return 'var(--status-danger-bg)';
  };

  return (
    <div className="consistency-heatmap">
      <div className="ch-header">
        <span className="ch-title">一致性热力图</span>
        <div className="ch-legend">
          <span className="ch-legend-item"><span className="ch-dot" style={{ background: 'var(--status-success)' }}></span>稳定</span>
          <span className="ch-legend-item"><span className="ch-dot" style={{ background: 'var(--status-warning)' }}></span>波动</span>
          <span className="ch-legend-item"><span className="ch-dot" style={{ background: 'var(--status-danger)' }}></span>离散</span>
        </div>
      </div>

      {/* 概览统计 */}
      <div className="ch-overview">
        <div className="ch-overview-item">
          <span className="ch-overview-label">最稳定击球</span>
          <span className="ch-overview-value" style={{ color: 'var(--status-success)' }}>
            {getStrokeLabel(mostStable.strokeId)}
          </span>
        </div>
        <div className="ch-overview-item">
          <span className="ch-overview-label">最离散击球</span>
          <span className="ch-overview-value" style={{ color: 'var(--status-danger)' }}>
            {getStrokeLabel(mostUnstable.strokeId)}
          </span>
        </div>
        <div className="ch-overview-item">
          <span className="ch-overview-label">有效击球</span>
          <span className="ch-overview-value">{validStrokes.length}</span>
        </div>
      </div>

      {/* 移动端横向滚动提示（仅 ≤768px 显示，CSS 控制） */}
      <span className="ch-scroll-hint">← 滑动查看更多击球 →</span>

      {/* 热力图主体 */}
      <div className="ch-grid-wrapper">
        <table className="ch-grid">
          <thead>
            <tr>
              <th className="ch-corner">指标 \ 击球</th>
              {validStrokes.map((s) => (
                <th
                  key={s.id}
                  className={`ch-col-header ${s.id === selectedStrokeId ? 'selected' : ''}`}
                  onClick={() => onSelectStroke(s.id)}
                >
                  {getStrokeLabel(s.id)}
                </th>
              ))}
              <th className="ch-consistency-col">一致性</th>
            </tr>
          </thead>
          <tbody>
            {sortedMetrics.map(({ config, strokeValues, cv, consistency }) => {
              const allValues = strokeValues.map((v) => v.value);
              return (
                <tr key={config.metricId}>
                  <td className="ch-row-header">{config.label}</td>
                  {strokeValues.map((sv) => (
                    <td
                      key={sv.strokeId}
                      className={`ch-cell ${sv.strokeId === selectedStrokeId ? 'selected' : ''}`}
                      style={{ background: getCellColor(sv.value, allValues) }}
                      onClick={() => onSelectStroke(sv.strokeId)}
                      title={`${config.label} · ${getStrokeLabel(sv.strokeId)}: ${sv.value.toFixed(config.unit === '' ? 2 : 0)}${config.unit}`}
                    >
                      <span className="ch-cell-value">
                        {sv.value.toFixed(config.unit === '' ? 2 : 0)}
                      </span>
                    </td>
                  ))}
                  <td className="ch-consistency-cell">
                    <span className="ch-consistency-tag" style={{ background: consistency.color }}>
                      {consistency.label}
                    </span>
                    <span className="ch-consistency-cv">CV {cv.toFixed(2)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="ch-hint">
        颜色越绿表示该次击球的指标值越接近中位数（越一致）。新手应先追求"每次都一样"，再优化具体数值。
      </div>
    </div>
  );
}
