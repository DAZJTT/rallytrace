/**
 * 技术要点雷达图
 *
 * 一眼看出各子项的水平（良好/注意/待改进/数据不足）
 * 基于 ForehandAnalysisResult 的 checkpoints 数据
 */
import type { ForehandAnalysisResult, ForehandCheckpoint } from '../../data/types';
import './SkillRadar.css';

interface SkillRadarProps {
  analysis: ForehandAnalysisResult | null;
}

/** 状态到数值的映射（用于雷达图半径） */
const STATUS_VALUES: Record<ForehandCheckpoint['status'], number> = {
  GOOD: 1,
  ATTENTION: 0.6,
  NEEDS_WORK: 0.3,
  INSUFFICIENT_DATA: 0,
};

const STATUS_LABELS: Record<ForehandCheckpoint['status'], string> = {
  GOOD: '良好',
  ATTENTION: '注意',
  NEEDS_WORK: '待改进',
  INSUFFICIENT_DATA: '数据不足',
};

const STATUS_COLORS: Record<ForehandCheckpoint['status'], string> = {
  GOOD: 'var(--status-success)',
  ATTENTION: 'var(--status-warning)',
  NEEDS_WORK: 'var(--status-danger)',
  INSUFFICIENT_DATA: 'var(--status-neutral)',
};

/** 雷达图半径（SVG viewBox 0-100） */
const RADIUS = 40;
const CENTER = 50;

/** 将角度转为坐标 */
function polarToCartesian(angle: number, radius: number): [number, number] {
  const rad = (angle - 90) * (Math.PI / 180);
  return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)];
}

export function SkillRadar({ analysis }: SkillRadarProps) {
  if (!analysis || analysis.checkpoints.length === 0) {
    return null;
  }

  const checkpoints = analysis.checkpoints;
  const count = checkpoints.length;
  const angleStep = 360 / count;

  // 计算每个顶点的坐标
  const points = checkpoints.map((cp, i) => {
    const angle = i * angleStep;
    const value = STATUS_VALUES[cp.status] ?? 0;
    const r = RADIUS * value;
    const [x, y] = polarToCartesian(angle, r);
    return { x, y, cp, angle };
  });

  // 雷达多边形路径
  const polygonPath = points.map((p) => `${p.x},${p.y}`).join(' ');

  // 网格圆（4 层：25%, 50%, 75%, 100%）
  const gridCircles = [0.25, 0.5, 0.75, 1].map((scale) => {
    const r = RADIUS * scale;
    return { r, scale };
  });

  // 轴线
  const axes = checkpoints.map((_, i) => {
    const angle = i * angleStep;
    const [x, y] = polarToCartesian(angle, RADIUS);
    return { x, y };
  });

  // 图例统计
  const statusCounts = checkpoints.reduce(
    (acc, cp) => {
      acc[cp.status] = (acc[cp.status] || 0) + 1;
      return acc;
    },
    {} as Record<ForehandCheckpoint['status'], number>
  );

  return (
    <div className="skill-radar">
      <div className="skill-radar-header">
        <h3 className="skill-radar-title">技术要点雷达图</h3>
        <span className="skill-radar-hint">一眼看出各子项水平</span>
      </div>
      <div className="skill-radar-body">
        <svg viewBox="0 0 100 100" className="skill-radar-svg">
          {/* 网格圆 */}
          {gridCircles.map((g, i) => (
            <circle
              key={i}
              cx={CENTER}
              cy={CENTER}
              r={g.r}
              fill="none"
              stroke="var(--color-border-secondary)"
              strokeWidth="0.3"
              opacity={0.5}
            />
          ))}

          {/* 轴线 */}
          {axes.map((axis, i) => (
            <line
              key={i}
              x1={CENTER}
              y1={CENTER}
              x2={axis.x}
              y2={axis.y}
              stroke="var(--color-border-secondary)"
              strokeWidth="0.2"
              opacity={0.4}
            />
          ))}

          {/* 雷达多边形 */}
          <polygon
            points={polygonPath}
            fill="var(--color-brand)"
            fillOpacity={0.2}
            stroke="var(--color-brand)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />

          {/* 顶点 */}
          {points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r="1.2"
              fill={STATUS_COLORS[p.cp.status]}
              stroke="var(--color-surface-primary)"
              strokeWidth="0.3"
            />
          ))}

          {/* 标签 */}
          {checkpoints.map((cp, i) => {
            const angle = i * angleStep;
            const [lx, ly] = polarToCartesian(angle, RADIUS + 8);
            return (
              <text
                key={i}
                x={lx}
                y={ly}
                textAnchor={lx < 45 ? 'end' : lx > 55 ? 'start' : 'middle'}
                dominantBaseline="middle"
                fontSize="3"
                fontWeight="700"
                fill="var(--color-text-primary)"
              >
                {cp.name}
              </text>
            );
          })}
        </svg>

        {/* 图例 */}
        <div className="skill-radar-legend">
          {(['GOOD', 'ATTENTION', 'NEEDS_WORK', 'INSUFFICIENT_DATA'] as ForehandCheckpoint['status'][]).map((status) => (
            <div key={status} className="skill-radar-legend-item">
              <span
                className="skill-radar-legend-dot"
                style={{ background: STATUS_COLORS[status] }}
              />
              <span className="skill-radar-legend-label">{STATUS_LABELS[status]}</span>
              <span className="skill-radar-legend-count">{statusCounts[status] || 0}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
