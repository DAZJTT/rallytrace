/**
 * 指标趋势曲线图组件
 *
 * 以 SVG 折线图展示 session 中所有击球的某项指标变化趋势。
 * Neubrutalism 风格：硬边框、硬阴影、0 圆角。
 */
import type { StrokeRep } from '../../data/types';
import './TrendChart.css';

export interface TrendMetricConfig {
  metricId: string;
  label: string;
  unit: string;
  extract: (stroke: StrokeRep) => number;
  /** 越低越好（如回位时间），否则越高越好 */
  lowerIsBetter?: boolean;
  /** 参考范围（可选，用于绘制参考带） */
  referenceRange?: { min: number; max: number };
}

interface TrendChartProps {
  strokes: StrokeRep[];
  selectedStrokeId: string | null;
  metrics: TrendMetricConfig[];
  onSelectStroke: (strokeId: string) => void;
}

const COLORS = [
  '#ff6b35', // 橙
  '#2563eb', // 蓝
  '#059669', // 绿
  '#d97706', // 深橙
  '#7c3aed', // 紫
  '#dc2626', // 红
  '#0891b2', // 青
  '#db2777', // 粉
];

export function TrendChart({
  strokes,
  selectedStrokeId,
  metrics,
  onSelectStroke,
}: TrendChartProps) {
  const validStrokes = strokes.filter((s) => s.userStatus === 'VALID');

  if (validStrokes.length === 0) {
    return (
      <div className="trend-chart">
        <div className="trend-chart-header">
          <span>指标趋势</span>
        </div>
        <div className="trend-chart-empty">暂无有效击球数据</div>
      </div>
    );
  }

  return (
    <div className="trend-chart">
      <div className="trend-chart-header">
        <span>指标趋势曲线</span>
        <span className="trend-chart-count">{validStrokes.length} 次击球</span>
      </div>

      <div className="trend-chart-grid">
        {metrics.map((metric, mIdx) => {
          const values = validStrokes.map((s) => metric.extract(s));
          const allVals = [...values];
          if (metric.referenceRange) {
            allVals.push(metric.referenceRange.min, metric.referenceRange.max);
          }
          const minVal = Math.min(...allVals);
          const maxVal = Math.max(...allVals);
          const valRange = maxVal - minVal || 1;

          const W = 100;
          const H = 40;
          const padding = 4;

          const points = values.map((v, i) => {
            const x = padding + (i / Math.max(values.length - 1, 1)) * (W - 2 * padding);
            const y = H - padding - ((v - minVal) / valRange) * (H - 2 * padding);
            return { x, y, value: v, strokeId: validStrokes[i].id };
          });

          const pathD = points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
            .join(' ');

          const color = COLORS[mIdx % COLORS.length];

          return (
            <div key={metric.metricId} className="trend-chart-item">
              <div className="trend-chart-item-header">
                <span className="trend-chart-item-label" style={{ color }}>
                  {metric.label}
                </span>
                <span className="trend-chart-item-unit">{metric.unit}</span>
              </div>

              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="trend-chart-svg"
                preserveAspectRatio="none"
              >
                {/* 参考范围带 */}
                {metric.referenceRange && (() => {
                  const refY1 = H - padding - ((metric.referenceRange.max - minVal) / valRange) * (H - 2 * padding);
                  const refY2 = H - padding - ((metric.referenceRange.min - minVal) / valRange) * (H - 2 * padding);
                  return (
                    <rect
                      x={padding}
                      y={Math.min(refY1, refY2)}
                      width={W - 2 * padding}
                      height={Math.abs(refY2 - refY1)}
                      fill={color}
                      fillOpacity={0.1}
                    />
                  );
                })()}

                {/* 折线 */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={color}
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />

                {/* 数据点 */}
                {points.map((p) => (
                  <circle
                    key={p.strokeId}
                    cx={p.x}
                    cy={p.y}
                    r={p.strokeId === selectedStrokeId ? 2.5 : 1.5}
                    fill={p.strokeId === selectedStrokeId ? color : '#fff'}
                    stroke={color}
                    strokeWidth={p.strokeId === selectedStrokeId ? 2 : 1}
                    className="trend-chart-point"
                    onClick={() => onSelectStroke(p.strokeId)}
                  />
                ))}
              </svg>

              <div className="trend-chart-item-range">
                <span>min {minVal.toFixed(metric.unit === '' ? 2 : 0)}</span>
                <span>max {maxVal.toFixed(metric.unit === '' ? 2 : 0)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="trend-chart-hint">
        点击数据点切换击球 · 阴影带为参考范围
      </div>
    </div>
  );
}
