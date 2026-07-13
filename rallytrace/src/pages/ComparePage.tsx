import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { PoseOverlay } from '../components/pose/PoseOverlay';
import { loadSeedData } from '../data/loader';
import { compareSessionMetrics } from '../services/comparison';
import { selectNextTrainingFocus } from '../services/training';
import { analyzeForehand, compareCheckpoints } from '../services/forehandAnalysis';
import type { PoseFrame, MetricSet, CheckpointStatus, JointName } from '../data/types';
import poseTemplate from '../data/seed/pose_replay_template.json';
import './ComparePage.css';

/**
 * 根据击球指标对模板峰值帧做小幅扰动，推导出示意性姿态帧。
 *
 * seed 数据只有一份姿态模板，但两次训练的指标不同。
 * 此函数让叠加对比能展示有意义的差异，而非完全重合。
 *
 * ⚠️ 这是基于代理指标的示意性推导，不是真实三维重建。
 */
function deriveFrameFromMetrics(template: PoseFrame, metrics: MetricSet): PoseFrame {
  // 深拷贝 points，避免修改模板
  const points: Record<JointName, [number, number]> = {
    ...template.points,
  } as Record<JointName, [number, number]>;

  // 1. 膝部加载角度（参考 80°）：角度越小 = 膝盖越弯曲 = 膝盖下移（Y 增大）
  const kneeDelta = (80 - metrics.kneeLoadAngleDeg) * 0.0025;
  points.leftKnee = [points.leftKnee[0], points.leftKnee[1] + kneeDelta];
  points.rightKnee = [points.rightKnee[0], points.rightKnee[1] + kneeDelta];

  // 2. 肩部转体（参考 22°）：转体越大 = 右肩越靠后（X 减小），左肩越靠前（X 增大）
  const shoulderDelta = (metrics.shoulderTurnProxyDeg - 22) * 0.0018;
  points.rightShoulder = [points.rightShoulder[0] - shoulderDelta, points.rightShoulder[1]];
  points.leftShoulder = [points.leftShoulder[0] + shoulderDelta * 0.6, points.leftShoulder[1]];

  // 3. 髋部转体（参考 12°）：类似肩部
  const hipDelta = (metrics.hipTurnProxyDeg - 12) * 0.0012;
  points.rightHip = [points.rightHip[0] - hipDelta, points.rightHip[1]];
  points.leftHip = [points.leftHip[0] + hipDelta * 0.6, points.leftHip[1]];

  // 4. 随挥完整度（参考 0.8）：越高 = 右腕越靠近完成位置（X 减小，越过身体）
  const wristDelta = (0.8 - metrics.followThroughCompleteness) * 0.18;
  points.rightWrist = [points.rightWrist[0] + wristDelta, points.rightWrist[1] - wristDelta * 0.3];
  // 右肘跟随右腕
  points.rightElbow = [points.rightElbow[0] + wristDelta * 0.4, points.rightElbow[1]];

  return { ...template, points };
}

const STATUS_LABELS: Record<CheckpointStatus, string> = {
  GOOD: '良好',
  ATTENTION: '注意',
  NEEDS_WORK: '待改进',
  INSUFFICIENT_DATA: '数据不足',
};

const STATUS_COLORS: Record<CheckpointStatus, string> = {
  GOOD: 'var(--status-success)',
  ATTENTION: 'var(--status-warning)',
  NEEDS_WORK: 'var(--status-danger)',
  INSUFFICIENT_DATA: 'var(--status-neutral)',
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

  // 叠加对比的帧数据：根据两次训练的指标差异推导出示意性姿态帧
  const overlayFrames = useMemo(() => {
    const poseFrames = poseTemplate.frames as unknown as PoseFrame[];
    const peakFrame = poseFrames.find((f) => f.stage === 'PEAK_PROXY') ?? poseFrames[0] ?? null;
    if (!peakFrame) return { baseline: null, current: null };
    const baselineStroke = baseline.strokes.find((s) => s.userStatus === 'VALID') ?? baseline.strokes[0];
    const currentStroke = current.strokes.find((s) => s.userStatus === 'VALID') ?? current.strokes[0];
    return {
      baseline: deriveFrameFromMetrics(peakFrame, baselineStroke.metrics),
      current: deriveFrameFromMetrics(peakFrame, currentStroke.metrics),
    };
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
      case 'improved': return 'var(--status-success)';
      case 'regressed': return 'var(--status-danger)';
      default: return 'var(--status-warning)';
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
                  style={{ background: directionColor(comp.direction), color: 'var(--color-text-inverse)' }}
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
                    style={{ background: STATUS_COLORS[cp.baselineStatus], color: 'var(--color-text-inverse)' }}
                  >
                    {STATUS_LABELS[cp.baselineStatus]}
                  </span>
                  <span className="compare-cp-arrow">{cp.improved ? '↑' : '→'}</span>
                  <span
                    className="brutal-tag"
                    style={{ background: STATUS_COLORS[cp.currentStatus], color: 'var(--color-text-inverse)' }}
                  >
                    {STATUS_LABELS[cp.currentStatus]}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 阶段对比叠加图 */}
        <div className="compare-overlay">
          <h2 className="compare-section-title">骨架叠加对比</h2>
          <p className="compare-section-desc">基线 vs 复测的峰值帧骨架叠加（根据击球指标差异推导），红色标注差异最大的关节</p>
          <PoseOverlay
            baselineFrame={overlayFrames.baseline}
            currentFrame={overlayFrames.current}
            baselineLabel={baseline.title}
            currentLabel={current.title}
          />
        </div>

        {/* 证据对比 */}
        <div className="compare-evidence">
          <h2 className="compare-section-title">三组证据对比</h2>
          <div className="compare-evidence-grid">
            {comparison.evidence.map((ev) => (
              <div key={ev.metricId} className="compare-evidence-card">
                <div className="compare-evidence-header">
                  <span className="brutal-tag" style={{
                    background: ev.status === 'STABLE_IMPROVEMENT' ? 'var(--status-success)' :
                      ev.status === 'POSSIBLE_IMPROVEMENT' ? 'var(--status-warning)' :
                      'var(--color-text-muted)',
                    color: 'var(--color-text-inverse)'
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
                <p className="compare-evidence-caveat">{ev.caveat}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 训练卡 */}
        <div className="compare-training">
          <h2 className="compare-section-title">下一次训练卡</h2>
          <div className="compare-training-card">
            <div className="compare-training-header">
              <span className="brutal-tag" style={{ background: 'var(--color-brand)', color: 'var(--color-brand-fg)' }}>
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
          <h3>科学边界</h3>
          <p>以上对比仅适用于相同机位、同一用户的个人纵向比较。不输出球速、旋转、拍面角、伤病诊断或职业相似度比较。</p>
        </div>

        <div className="compare-footer">
          <Link to="/" className="brutal-btn">← 返回首页</Link>
        </div>
      </div>
    </Layout>
  );
}