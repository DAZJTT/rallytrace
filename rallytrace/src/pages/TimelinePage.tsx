/**
 * 进度时间线页面（MVP）
 *
 * 跨 session 展示四项核心指标的中位数趋势，体现"个人纵向变化"的产品愿景。
 * 每个指标一张迷你折线图，点可点击进入对应 session。
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { loadSeedData } from '../data/loader';
import { summarizeSessionMetrics } from '../services/metrics';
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

function TrendChart({ config, sessions }: { config: MetricTrendConfig; sessions: SessionPoint[] }) {
  if (sessions.length === 0) {
    return <div className="timeline-empty">暂无数据</div>;
  }

  const values = sessions.map((s) => s.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;
  // 留出 10% padding
  const pad = range * 0.15;
  const yMin = minVal - pad;
  const yMax = maxVal + pad;
  const yRange = yMax - yMin || 1;

  const W = 100;
  const H = 40;
  const padX = 6;
  const padY = 6;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const points = sessions.map((s, i) => ({
    x: sessions.length === 1 ? W / 2 : padX + (i / (sessions.length - 1)) * innerW,
    y: padY + (1 - (s.value - yMin) / yRange) * innerH,
  }));

  const linePath = buildLinePath(points);

  // 趋势判定：首末对比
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
      <svg viewBox={`0 0 ${W} ${H}`} className="timeline-chart-svg" preserveAspectRatio="none">
        {/* 基线（首值） */}
        <line
          x1={padX}
          y1={points[0].y}
          x2={W - padX}
          y2={points[0].y}
          stroke="#888"
          strokeWidth="0.3"
          strokeDasharray="1 1"
        />
        {/* 折线 */}
        <path d={linePath} fill="none" stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round" strokeLinecap="round" />
        {/* 数据点 */}
        {points.map((p, i) => (
          <a key={i} href={`/session/${sessions[i].sessionId}`} className="timeline-point-link">
            <circle cx={p.x} cy={p.y} r="1.6" fill="currentColor" stroke="#fff" strokeWidth="0.4" />
            <title>{sessions[i].sessionTitle} · {sessions[i].date} · {sessions[i].value.toFixed(config.unit === '' ? 2 : 0)}{config.unit}（样本 {sessions[i].sampleCount}）</title>
          </a>
        ))}
      </svg>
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

  // 按日期升序排列
  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => a.date.localeCompare(b.date)),
    [sessions]
  );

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

  return (
    <Layout>
      <div className="timeline-page">
        <h1 className="timeline-title">📈 进度时间线</h1>
        <p className="timeline-subtitle">
          跨 {sessionCount} 次训练的核心指标中位数趋势 · 个人纵向变化，不与职业对标
        </p>

        <div className="timeline-grid">
          {trends.map(({ config, points }) => (
            <TrendChart key={config.metricId} config={config} sessions={points} />
          ))}
        </div>

        <div className="timeline-sessions">
          <h3>训练记录</h3>
          <div className="timeline-sessions-list">
            {sortedSessions.map((s) => (
              <Link
                key={s.id}
                to={`/session/${s.id}`}
                className="timeline-session-item brutal-btn small"
              >
                <span className="timeline-session-date">{s.date}</span>
                <span className="timeline-session-title">{s.title}</span>
                <span className="timeline-session-count">
                  有效 {s.strokes.filter((st) => st.userStatus === 'VALID').length} 次
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="timeline-disclaimer">
          ⚠️ 以上指标为基于二维视频的代理值，仅用于个人纵向比较，不是真实三维测量数据。
          点位可点击进入对应训练详情。
        </div>
      </div>
    </Layout>
  );
}
