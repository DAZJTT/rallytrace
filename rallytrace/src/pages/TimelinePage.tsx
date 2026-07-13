/**
 * 训练日历与趋势页面
 *
 * 跨 session 展示核心指标的长期趋势，体现"个人纵向变化"的产品愿景。
 * 支持多指标切换、训练重点标注、个人基线带。
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { FloatingNav } from '../components/layout/FloatingNav';
import { loadSeedData } from '../data/loader';
import { summarizeSessionMetrics, calculateInterquartileRange } from '../services/metrics';
import { compareSessionMetrics, type MetricComparison } from '../services/comparison';
import { loadTrainingHistory } from '../services/trainingFocusStore';
import './TimelinePage.css';

interface MetricTrendConfig {
  metricId: string;
  label: string;
  unit: string;
  lowerIsBetter: boolean;
  extract: (s: ReturnType<typeof summarizeSessionMetrics>) => { median: number; sampleCount: number };
}

const TREND_METRICS: MetricTrendConfig[] = [
  { metricId: 'recoveryDurationMs', label: '回位时间', unit: 'ms', lowerIsBetter: true, extract: (s) => s.recoveryDurationMs },
  { metricId: 'followThroughCompleteness', label: '随挥完整度', unit: '', lowerIsBetter: false, extract: (s) => s.followThroughCompleteness },
  { metricId: 'kneeLoadAngleDeg', label: '膝部加载', unit: '°', lowerIsBetter: false, extract: (s) => s.kneeLoadAngleDeg },
  { metricId: 'separationProxyDeg', label: '肩髋分离', unit: '°', lowerIsBetter: false, extract: (s) => s.separationProxyDeg },
];

interface SessionPoint {
  sessionId: string;
  sessionTitle: string;
  date: string;
  value: number;
  sampleCount: number;
}

/** 计算折线图 SVG 路径 */
function buildLinePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(3)} ${p.y.toFixed(3)}`)
    .join(' ');
}

/** 对比方向标签 */
function directionLabel(d: MetricComparison['direction']): string {
  switch (d) {
    case 'improved': return '改善';
    case 'regressed': return '退步';
    default: return '平稳';
  }
}

/** 对比方向颜色 */
function directionColor(d: MetricComparison['direction']): string {
  switch (d) {
    case 'improved': return 'var(--status-success)';
    case 'regressed': return 'var(--status-danger)';
    default: return 'var(--status-warning)';
  }
}

function TrendChart({ config, sessions }: { config: MetricTrendConfig; sessions: SessionPoint[] }) {
  const navigate = useNavigate();

  if (sessions.length === 0) {
    return <div className="timeline-empty">暂无数据</div>;
  }

  const W = 100;
  const H = 40;
  const padX = 6;
  const padYTop = 6;
  const innerW = W - padX * 2;
  const innerH = H - 12;

  const values = sessions.map((s) => s.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;
  const pad = range * 0.15;
  const yMin = minVal - pad;
  const yMax = maxVal + pad;
  const yRange = yMax - yMin || 1;

  // 个人基线带（所有值 IQR）
  const { q1, q3 } = calculateInterquartileRange(values);
  const baselineY1 = padYTop + (1 - (q3 - yMin) / yRange) * innerH;
  const baselineY2 = padYTop + (1 - (q1 - yMin) / yRange) * innerH;

  const points = sessions.map((s, i) => ({
    x: sessions.length === 1 ? W / 2 : padX + (i / (sessions.length - 1)) * innerW,
    y: padYTop + (1 - (s.value - yMin) / yRange) * innerH,
  }));

  const linePath = buildLinePath(points);

  // 趋势判定
  const first = sessions[0].value;
  const last = sessions[sessions.length - 1].value;
  const change = last - first;
  const changePercent = first !== 0 ? (change / Math.abs(first)) * 100 : 0;
  const improved = config.lowerIsBetter ? change < 0 : change > 0;
  const trendLabel = improved ? '↑ 改善' : change === 0 ? '→ 持平' : '↓ 回退';
  const trendClass = improved ? 'trend-up' : change === 0 ? 'trend-flat' : 'trend-down';

  return (
    <div className={`timeline-chart ${trendClass}`}>
      <div className="timeline-chart-header">
        <span className="timeline-chart-label">{config.label}</span>
        <span className={`timeline-chart-trend ${trendClass}`}>{trendLabel}</span>
      </div>
      <div className="timeline-chart-plot">
        <svg viewBox={`0 0 ${W} ${H}`} className="timeline-chart-svg" preserveAspectRatio="none">
          {/* 个人基线带（Q1-Q3） */}
          <rect
            x={padX}
            y={Math.min(baselineY1, baselineY2)}
            width={innerW}
            height={Math.abs(baselineY2 - baselineY1)}
            fill="rgba(5, 150, 105, 0.1)"
          />
          {/* 基线（首值） */}
          <line
            x1={padX}
            y1={points[0].y}
            x2={W - padX}
            y2={points[0].y}
            style={{ stroke: 'var(--status-neutral)' }}
            strokeWidth="0.3"
            strokeDasharray="1 1"
          />
          {/* 折线：non-scaling-stroke 保证线宽不被各向异性缩放拉变形 */}
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* 数据点用 HTML 实现，圆形不随 SVG 缩放变形；点击进入训练详情 */}
        {points.map((p, i) => (
          <button
            key={i}
            type="button"
            className="timeline-point-link"
            style={{
              left: `${(p.x / W) * 100}%`,
              top: `${(p.y / H) * 100}%`,
            }}
            title={`${sessions[i].sessionTitle} · ${sessions[i].date} · ${sessions[i].value.toFixed(config.unit === '' ? 2 : 0)}${config.unit}（样本 ${sessions[i].sampleCount}）`}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/session/${sessions[i].sessionId}`);
            }}
          />
        ))}
      </div>
      <div className="timeline-chart-axis">
        {sessions.map((s) => (
          <span key={s.sessionId} className="timeline-chart-tick">
            {s.date.slice(5)}
          </span>
        ))}
      </div>
      <div className="timeline-chart-values">
        <span>{minVal.toFixed(config.unit === '' ? 2 : 0)}{config.unit}</span>
        <span className="timeline-chart-change">
          {changePercent > 0 ? '+' : ''}{changePercent.toFixed(1)}%
        </span>
        <span>{maxVal.toFixed(config.unit === '' ? 2 : 0)}{config.unit}</span>
      </div>
    </div>
  );
}

export function TimelinePage() {
  const data = loadSeedData();
  const { sessions } = data;
  const [selectedMetric, setSelectedMetric] = useState(0);

  // 读取训练历史（localStorage）
  const trainingHistory = useMemo(() => loadTrainingHistory(), []);

  // 按日期升序排列
  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => a.date.localeCompare(b.date)),
    [sessions]
  );

  // 最近两次训练的前后对比（整合前后对比功能）
  const recentComparison = useMemo<{ baseline: typeof sortedSessions[number]; current: typeof sortedSessions[number]; metrics: MetricComparison[] } | null>(() => {
    if (sortedSessions.length < 2) return null;
    const baseline = sortedSessions[sortedSessions.length - 2];
    const current = sortedSessions[sortedSessions.length - 1];
    return {
      baseline,
      current,
      metrics: compareSessionMetrics(baseline, current),
    };
  }, [sortedSessions]);

  // 为每个指标构建跨 session 的中位数序列
  const trends = useMemo(() => {
    return TREND_METRICS.map((config) => {
      const points: SessionPoint[] = sortedSessions.map((s) => {
        const summary = summarizeSessionMetrics(s.strokes);
        const item = config.extract(summary);
        return {
          sessionId: s.id,
          sessionTitle: s.title,
          date: s.date,
          value: item.median,
          sampleCount: item.sampleCount,
        };
      });
      return { config, points };
    });
  }, [sortedSessions]);

  const sessionCount = sortedSessions.length;
  const totalStrokes = sortedSessions.reduce(
    (sum, s) => sum + s.strokes.filter((st) => st.userStatus === 'VALID').length,
    0
  );

  return (
    <Layout>
      <div className="timeline-page">
        <h1 className="timeline-title">训练日历</h1>
        <p className="timeline-subtitle">
          跨 {sessionCount} 次训练 · {totalStrokes} 次有效击球 · 个人纵向变化，不与职业对标
        </p>

        {/* 概览统计 */}
        <div className="timeline-overview">
          <div className="timeline-overview-item">
            <span className="timeline-overview-label">训练次数</span>
            <span className="timeline-overview-value">{sessionCount}</span>
          </div>
          <div className="timeline-overview-item">
            <span className="timeline-overview-label">总有效击球</span>
            <span className="timeline-overview-value">{totalStrokes}</span>
          </div>
          <div className="timeline-overview-item">
            <span className="timeline-overview-label">训练天数跨度</span>
            <span className="timeline-overview-value">
              {sessionCount >= 2
                ? Math.round((new Date(sortedSessions[sessionCount - 1].date).getTime() - new Date(sortedSessions[0].date).getTime()) / 86400000)
                : 0
              } 天
            </span>
          </div>
          <div className="timeline-overview-item">
            <span className="timeline-overview-label">已保存重点</span>
            <span className="timeline-overview-value">{trainingHistory.length}</span>
          </div>
        </div>

        {/* 最近两次训练前后对比摘要 */}
        {recentComparison && (
          <section className="timeline-compare">
            <div className="timeline-compare-header">
              <h2 className="timeline-compare-title">前后对比</h2>
              <span className="timeline-compare-sessions">
                {recentComparison.baseline.title} → {recentComparison.current.title}
              </span>
            </div>
            <div className="timeline-compare-grid">
              {recentComparison.metrics.map((comp) => {
                const isPct = comp.metricId === 'followThroughCompleteness';
                return (
                  <div key={comp.metricId} className="timeline-compare-card">
                    <div className="timeline-compare-card-header">
                      <span className="timeline-compare-card-label">{comp.label}</span>
                      <span
                        className="brutal-tag small"
                        style={{ background: directionColor(comp.direction), color: 'var(--color-text-inverse)' }}
                      >
                        {directionLabel(comp.direction)}
                      </span>
                    </div>
                    <div className="timeline-compare-card-body">
                      <div className="timeline-compare-card-col">
                        <span className="timeline-compare-card-col-label">上次</span>
                        <span className="timeline-compare-card-col-value">
                          {comp.baseline.median.toFixed(isPct ? 2 : 0)}
                        </span>
                      </div>
                      <div className="timeline-compare-card-arrow">
                        <span className="timeline-compare-card-change" style={{ color: directionColor(comp.direction) }}>
                          {comp.changePercent > 0 ? '+' : ''}{comp.changePercent.toFixed(1)}%
                        </span>
                        <span className="timeline-compare-card-arrow-icon">→</span>
                      </div>
                      <div className="timeline-compare-card-col">
                        <span className="timeline-compare-card-col-label">本次</span>
                        <span
                          className="timeline-compare-card-col-value"
                          style={{ color: directionColor(comp.direction) }}
                        >
                          {comp.current.median.toFixed(isPct ? 2 : 0)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="timeline-compare-actions">
              <Link to="/compare" className="brutal-btn small">
                查看完整对比详情
              </Link>
              <Link to="/training-card" className="brutal-btn small primary">
                生成训练计划
              </Link>
            </div>
          </section>
        )}

        {/* 指标切换器 */}
        <div className="timeline-metric-switcher">
          {TREND_METRICS.map((m, idx) => (
            <button
              key={m.metricId}
              className={`timeline-metric-btn ${selectedMetric === idx ? 'active' : ''}`}
              onClick={() => setSelectedMetric(idx)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* 选中指标的大图 */}
        <div className="timeline-chart-large">
          <TrendChart config={trends[selectedMetric].config} sessions={trends[selectedMetric].points} />
        </div>

        {/* 所有指标的小图网格 */}
        <div className="timeline-grid">
          {trends.map(({ config, points }, idx) => (
            <div
              key={config.metricId}
              className={`timeline-chart-wrapper ${selectedMetric === idx ? 'selected' : ''}`}
              onClick={() => setSelectedMetric(idx)}
            >
              <TrendChart config={config} sessions={points} />
            </div>
          ))}
        </div>

        {/* 训练记录列表 */}
        <div className="timeline-sessions">
          <h3>训练记录</h3>
          <div className="timeline-sessions-list">
            {sortedSessions.map((s) => {
              const validCount = s.strokes.filter((st) => st.userStatus === 'VALID').length;
              const hasHistory = trainingHistory.find((h) => h.sessionId === s.id);
              return (
                <Link
                  key={s.id}
                  to={`/session/${s.id}`}
                  className="timeline-session-item brutal-btn small"
                >
                  <span className="timeline-session-date">{s.date}</span>
                  <span className="timeline-session-title">{s.title}</span>
                  <span className="timeline-session-count">
                    有效 {validCount} 次
                  </span>
                  {hasHistory?.focus && (
                    <span className="timeline-session-focus" title={hasHistory.focus.title}>
                      重点
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="timeline-disclaimer">
          以上指标为基于二维视频的代理值，仅用于个人纵向比较，不是真实三维测量数据。
          绿色阴影带为个人 Q1-Q3 范围。点位可点击进入对应训练详情。
        </div>
      </div>
      <FloatingNav prevTo="/training-card" prevLabel="训练计划" />
    </Layout>
  );
}
