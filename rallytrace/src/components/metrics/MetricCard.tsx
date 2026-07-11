import type { StrokeRep } from '../../data/types';
import './MetricCard.css';

interface MetricCardProps {
  stroke: StrokeRep | null;
}

const METRIC_DEFS = [
  { key: 'recoveryDurationMs', label: '回位时间', unit: 'ms', desc: '击球后回到准备姿势的时间，越低表示回位越快' },
  { key: 'followThroughCompleteness', label: '随挥完整度', unit: '', desc: '随挥阶段动作完整性的二维代理值' },
  { key: 'kneeLoadAngleDeg', label: '膝部加载角度', unit: '°', desc: '加载阶段膝部屈曲的二维角度趋势' },
  { key: 'separationProxyDeg', label: '肩髋分离代理', unit: '°', desc: '肩线与髋线旋转差异的二维代理值' },
] as const;

export function MetricCard({ stroke }: MetricCardProps) {
  if (!stroke) {
    return (
      <div className="metric-card">
        <h3 className="metric-card-title">击球指标</h3>
        <div className="metric-card-empty">请选择一次击球查看指标</div>
      </div>
    );
  }

  const m = stroke.metrics;
  const isLowConf = m.confidence < 0.8;

  return (
    <div className="metric-card">
      <h3 className="metric-card-title">
        #{stroke.id.toUpperCase()} 指标
        {isLowConf && <span className="metric-card-lowconf">低置信度</span>}
      </h3>

      <div className="metric-card-grid">
        {METRIC_DEFS.map((def) => {
          const value = m[def.key as keyof typeof m] as number;
          return (
            <div key={def.key} className="metric-card-item">
              <div className="metric-card-item-label">{def.label}</div>
              <div className="metric-card-item-value">
                {typeof value === 'number' ? value.toFixed(def.key === 'followThroughCompleteness' ? 2 : 0) : value}
                {def.unit && <span className="metric-card-item-unit">{def.unit}</span>}
              </div>
              <div className="metric-card-item-desc">{def.desc}</div>
            </div>
          );
        })}
      </div>

      <div className="metric-card-footer">
        <div className="metric-card-conf">
          <span>检测置信度</span>
          <div className="metric-card-conf-bar">
            <div
              className="metric-card-conf-fill"
              style={{ width: `${stroke.detectionConfidence * 100}%` }}
            />
          </div>
          <span>{stroke.detectionConfidence.toFixed(2)}</span>
        </div>
        <div className="metric-card-disclaimer">
          ⚠️ 本页面展示的是基于二维视频的代理指标，不是真实三维测量数据。
        </div>
      </div>
    </div>
  );
}