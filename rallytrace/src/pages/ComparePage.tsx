import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { loadSeedData } from '../data/loader';
import { compareSessionMetrics } from '../services/comparison';
import { selectNextTrainingFocus } from '../services/training';
import { analyzeForehand, compareCheckpoints } from '../services/forehandAnalysis';
import type { PoseFrame, CheckpointStatus } from '../data/types';
import poseTemplate from '../data/seed/pose_replay_template.json';
import './ComparePage.css';

const STATUS_LABELS: Record<CheckpointStatus, string> = {
  GOOD: '良好',
  ATTENTION: '注意',
  NEEDS_WORK: '待改进',
  INSUFFICIENT_DATA: '数据不足',
};

const STATUS_COLORS: Record<CheckpointStatus, string> = {
  GOOD: '#059669',
  ATTENTION: '#d97706',
  NEEDS_WORK: '#dc2626',
  INSUFFICIENT_DATA: '#888',
};

export function ComparePage() {
  const data = loadSeedData();
  const { sessions, comparison } = data;
  const baseline = sessions[0];
  const current = sessions[1];

  const comparisons = useMemo(
    () => compareSessionMetrics(baseline, current),
    [baseline, current]
  );

  const focus = useMemo(
    () => selectNextTrainingFocus(baseline, current),
    [baseline, current]
  );

  // 正手要点对比：取两次训练的第一次有效击球进行对比
  const checkpointComparison = useMemo(() => {
    const poseFrames = poseTemplate.frames as unknown as PoseFrame[];
    const baselineStroke = baseline.strokes.find((s) => s.userStatus === 'VALID') ?? baseline.strokes[0];
    const currentStroke = current.strokes.find((s) => s.userStatus === 'VALID') ?? current.strokes[0];
    const baselineAnalysis = analyzeForehand(baselineStroke.id, baselineStroke.metrics, poseFrames);
    const currentAnalysis = analyzeForehand(currentStroke.id, currentStroke.metrics, poseFrames);
    return compareCheckpoints(baselineAnalysis, currentAnalysis);
  }, [baseline, current]);

  const directionLabel = (d: string) => {
    switch (d) {
      case 'improved': return '改善';
      case 'regressed': return '退步';
      default: return '平稳';
    }
  };

  const directionColor = (d: string) => {
    switch (d) {
      case 'improved': return 'var(--color-accent-green)';
      case 'regressed': return 'var(--color-danger)';
      default: return 'var(--color-accent-yellow)';
    }
  };

  return (
    <Layout>
      <div className="compare">
        <h1 className="compare-title">
          前后对比
          <span className="compare-subtitle">
            {baseline.title} → {current.title}
          </span>
        </h1>

        {/* 指标对比 */}
        <div className="compare-grid">
          {comparisons.map((comp) => (
            <div key={comp.metricId} className="compare-card">
              <div className="compare-card-header">
                <span className="compare-card-label">{comp.label}</span>
                <span
                  className="brutal-tag"
                  style={{ background: directionColor(comp.direction), color: '#fff' }}
                >
                  {directionLabel(comp.direction)}
                </span>
              </div>

              <div className="compare-card-body">
                <div className="compare-card-col">
                  <div className="compare-card-col-label">基线</div>
                  <div className="compare-card-col-value">
                    {comp.baseline.median.toFixed(comp.metricId === 'followThroughCompleteness' ? 2 : 0)}
                  </div>
                  <div className="compare-card-col-range">
                    Q1: {comp.baseline.q1.toFixed(1)} — Q3: {comp.baseline.q3.toFixed(1)}
                  </div>
                  <div className="compare-card-col-n">
                    {comp.baseline.sampleCount} 样本
                  </div>
                </div>

                <div className="compare-card-arrow">
                  <div className="compare-card-change">
                    {comp.changePercent > 0 ? '+' : ''}{comp.changePercent.toFixed(1)}%
                  </div>
                  <div className="compare-card-arrow-icon">→</div>
                </div>

                <div className="compare-card-col">
                  <div className="compare-card-col-label">复测</div>
                  <div className="compare-card-col-value" style={{ color: directionColor(comp.direction) }}>
                    {comp.current.median.toFixed(comp.metricId === 'followThroughCompleteness' ? 2 : 0)}
                  </div>
                  <div className="compare-card-col-range">
                    Q1: {comp.current.q1.toFixed(1)} — Q3: {comp.current.q3.toFixed(1)}
                  </div>
                  <div className="compare-card-col-n">
                    {comp.current.sampleCount} 样本
                  </div>
                </div>
              </div>

              <div className="compare-card-conf">
                置信度: {comp.baseline.confidence.toFixed(2)} → {comp.current.confidence.toFixed(2)}
              </div>
            </div>
          ))}
        </div>

        {/* 正手技术要点对比 */}
        <div className="compare-checkpoints">
          <h2 className="compare-section-title">正手技术要点对比</h2>
          <p className="compare-section-desc">基线 vs 复测的 16 项技术要点状态变化</p>
          <div className="compare-cp-grid">
            {checkpointComparison.map((cp) => (
              <div key={cp.checkpointId} className="compare-cp-item">
                <div className="compare-cp-name">{cp.name}</div>
                <div className="compare-cp-statuses">
                  <span
                    className="brutal-tag"
                    style={{ background: STATUS_COLORS[cp.baselineStatus], color: '#fff' }}
                  >
                    {STATUS_LABELS[cp.baselineStatus]}
                  </span>
                  <span className="compare-cp-arrow">{cp.improved ? '↑' : '→'}</span>
                  <span
                    className="brutal-tag"
                    style={{ background: STATUS_COLORS[cp.currentStatus], color: '#fff' }}
                  >
                    {STATUS_LABELS[cp.currentStatus]}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 证据对比 */}
        <div className="compare-evidence">
          <h2 className="compare-section-title">三组证据对比</h2>
          <div className="compare-evidence-grid">
            {comparison.evidence.map((ev) => (
              <div key={ev.metricId} className="compare-evidence-card">
                <div className="compare-evidence-header">
                  <span className="brutal-tag" style={{
                    background: ev.status === 'STABLE_IMPROVEMENT' ? 'var(--color-accent-green)' :
                      ev.status === 'POSSIBLE_IMPROVEMENT' ? 'var(--color-accent-yellow)' :
                      'var(--color-text-muted)',
                    color: '#fff'
                  }}>
                    {ev.status === 'STABLE_IMPROVEMENT' ? '稳定改善' :
                     ev.status === 'POSSIBLE_IMPROVEMENT' ? '可能改善' : '无明显变化'}
                  </span>
                </div>
                <p className="compare-evidence-text">{ev.explanation}</p>
                {ev.representativePairs.length > 0 && (
                  <div className="compare-evidence-pairs">
                    {ev.representativePairs.map((pair, i) => (
                      <span key={i} className="brutal-tag">
                        #{pair.baselineStrokeId.toUpperCase()} vs #{pair.currentStrokeId.toUpperCase()}
                      </span>
                    ))}
                  </div>
                )}
                <p className="compare-evidence-caveat">⚠️ {ev.caveat}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 训练卡 */}
        <div className="compare-training">
          <h2 className="compare-section-title">下一次训练卡</h2>
          <div className="compare-training-card">
            <div className="compare-training-header">
              <span className="brutal-tag" style={{ background: 'var(--color-accent)', color: '#fff' }}>
                {focus.title}
              </span>
            </div>
            <p className="compare-training-instruction">{focus.instruction}</p>
            <p className="compare-training-reason">{focus.reason}</p>
            <div className="compare-training-actions">
              <Link to="/session/session-current" className="brutal-btn primary">
                返回工作台
              </Link>
            </div>
          </div>
        </div>

        {/* 科学边界 */}
        <div className="compare-boundary">
          <h3>⚠️ 科学边界</h3>
          <p>以上对比仅适用于相同机位、同一用户的个人纵向比较。不输出球速、旋转、拍面角、伤病诊断或职业相似度比较。</p>
        </div>

        <div className="compare-footer">
          <Link to="/" className="brutal-btn">← 返回首页</Link>
        </div>
      </div>
    </Layout>
  );
}