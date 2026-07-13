import { useState, useMemo } from 'react';
import type { ForehandAnalysisResult, ForehandCheckpoint, CheckpointStatus, CheckpointCategory } from '../../data/types';
import { summarizeCheckpoints, getCheckpointsByCategory, filterCheckpointsByLevel, CHECKPOINT_LEVELS, type UserLevel } from '../../services/forehandAnalysis';
import { annotateWithBaseline, type PersonalBaseline, type BaselineStatus } from '../../services/personalBaseline';
import './ForehandChecklist.css';

interface ForehandChecklistProps {
  analysis: ForehandAnalysisResult | null;
  /** 初始水平等级，默认 BEGINNER */
  initialLevel?: UserLevel;
  /** 个人基线（可选，用于展示个人纵向对比） */
  baseline?: PersonalBaseline | null;
  /** 跳转到对应阶段的视频帧（证据对比直连） */
  onJumpToCategory?: (category: CheckpointCategory) => void;
}

const BASELINE_TAG_CONFIG: Record<BaselineStatus, { label: string; className: string }> = {
  STABLE: { label: '常态', className: 'fc-baseline-tag--stable' },
  DEVIATED_UP: { label: '偏离↑', className: 'fc-baseline-tag--deviated-up' },
  DEVIATED_DOWN: { label: '偏离↓', className: 'fc-baseline-tag--deviated-down' },
  INSUFFICIENT_BASELINE: { label: '基线不足', className: 'fc-baseline-tag--insufficient' },
};

const STATUS_CONFIG: Record<CheckpointStatus, { label: string; className: string; color: string }> = {
  GOOD: { label: '良好', className: 'cp-status--good', color: 'var(--status-success)' },
  ATTENTION: { label: '注意', className: 'cp-status--attention', color: 'var(--status-warning)' },
  NEEDS_WORK: { label: '待改进', className: 'cp-status--needs-work', color: 'var(--status-danger)' },
  INSUFFICIENT_DATA: { label: '数据不足', className: 'cp-status--insufficient', color: 'var(--status-neutral)' },
};

const CATEGORY_LABELS: Record<CheckpointCategory, string> = {
  PREPARATION: '准备 / 引拍',
  LOADING: '加载 / 蓄力',
  SWING: '向前挥拍',
  CONTACT: '动作峰值代理点',
  FOLLOW_THROUGH: '随挥',
};

const LEVEL_LABELS: Record<UserLevel, string> = {
  BEGINNER: '新手（3 项）',
  INTERMEDIATE: '进阶（6 项）',
  ADVANCED: '完整（16 项）',
};

export function ForehandChecklist({ analysis, initialLevel = 'BEGINNER', baseline, onJumpToCategory }: ForehandChecklistProps) {
  const [level, setLevel] = useState<UserLevel>(initialLevel);
  const [expanded, setExpanded] = useState(false);

  // 按水平筛选要点，并附加个人基线信息
  const visibleCheckpoints = useMemo(() => {
    if (!analysis) return [];
    const base = level === 'ADVANCED' || expanded
      ? analysis.checkpoints
      : filterCheckpointsByLevel(analysis.checkpoints, level);
    // 若基线可用，附加基线判定
    if (baseline && baseline.available) {
      return annotateWithBaseline(base, baseline);
    }
    return base;
  }, [analysis, level, expanded, baseline]);

  if (!analysis) {
    return (
      <div className="forehand-checklist">
        <h3 className="fc-title">正手技术要点</h3>
        <div className="fc-empty">请选择一次击球查看技术要点分析</div>
      </div>
    );
  }

  const summary = summarizeCheckpoints(analysis.checkpoints);
  const byCategory = getCheckpointsByCategory(visibleCheckpoints);
  const hiddenCount = analysis.checkpoints.length - visibleCheckpoints.length;

  return (
    <div className="forehand-checklist">
      <h3 className="fc-title">
        正手技术要点
        <span className="fc-stroke-id">击球分析</span>
      </h3>

      {/* 水平切换 */}
      <div className="fc-level-switcher">
        {(Object.keys(LEVEL_LABELS) as UserLevel[]).map((lv) => (
          <button
            key={lv}
            className={`fc-level-btn ${level === lv ? 'fc-level-btn--active' : ''}`}
            onClick={() => { setLevel(lv); setExpanded(false); }}
          >
            {LEVEL_LABELS[lv]}
          </button>
        ))}
      </div>

      {/* 概览统计（始终基于全部 16 项） */}
      <div className="fc-summary">
        <div className="fc-summary-item">
          <span className="fc-summary-value" style={{ color: 'var(--status-success)' }}>{summary.good}</span>
          <span className="fc-summary-label">良好</span>
        </div>
        <div className="fc-summary-item">
          <span className="fc-summary-value" style={{ color: 'var(--status-warning)' }}>{summary.attention}</span>
          <span className="fc-summary-label">注意</span>
        </div>
        <div className="fc-summary-item">
          <span className="fc-summary-value" style={{ color: 'var(--status-danger)' }}>{summary.needsWork}</span>
          <span className="fc-summary-label">待改进</span>
        </div>
        <div className="fc-summary-item">
          <span className="fc-summary-value" style={{ color: 'var(--status-neutral)' }}>{summary.insufficient}</span>
          <span className="fc-summary-label">数据不足</span>
        </div>
      </div>

      {/* 按阶段分组展示 */}
      <div className="fc-groups">
        {(Object.entries(byCategory) as [CheckpointCategory, ForehandCheckpoint[]][])
          .filter(([, items]) => items.length > 0)
          .map(([category, items]) => (
            <div key={category} className="fc-group">
              <div className="fc-group-header">{CATEGORY_LABELS[category]}</div>
              <div className="fc-items">
                {items.map((cp) => {
                  const config = STATUS_CONFIG[cp.status];
                  // 基线信息（当 baseline 可用时由 annotateWithBaseline 附加）
                  const baselineStatus = (cp as ForehandCheckpoint & { baselineStatus?: BaselineStatus }).baselineStatus;
                  const baselineLabel = (cp as ForehandCheckpoint & { baselineLabel?: string }).baselineLabel;
                  const hasBaseline = baselineStatus && baselineStatus !== 'INSUFFICIENT_BASELINE';
                  const baselineConfig = baselineStatus ? BASELINE_TAG_CONFIG[baselineStatus] : null;
                  return (
                    <div key={cp.id} className={`fc-item ${config.className}`}>
                      <div className="fc-item-header">
                        <span className="fc-item-name">{cp.name}</span>
                        <span className="fc-item-status" style={{ background: config.color }}>
                          {config.label}
                        </span>
                      </div>
                      <div className="fc-item-body">
                        <div className="fc-item-proxy">
                          <span className="fc-item-proxy-label">{cp.proxyLabel}:</span>
                          <span className="fc-item-value">
                            {cp.value !== null ? cp.value : '—'}
                            {cp.value !== null && <span className="fc-item-unit">{cp.unit}</span>}
                          </span>
                          <span className="fc-item-range">
                            参考范围: {cp.referenceRange.min}—{cp.referenceRange.max}{cp.unit}
                          </span>
                        </div>
                        <div className="fc-item-actions">
                          <div className="fc-item-conf">
                            置信度 {cp.confidence.toFixed(2)}
                          </div>
                          {onJumpToCategory && (
                            <button
                              className="fc-item-video-btn"
                              onClick={() => onJumpToCategory(cp.category)}
                              title="跳转到视频中对应阶段"
                            >
                              视频
                            </button>
                          )}
                        </div>
                      </div>
                      {hasBaseline && baselineConfig && (
                        <div className="fc-item-baseline">
                          <span className={`fc-baseline-tag ${baselineConfig.className}`}>
                            {baselineConfig.label}
                          </span>
                          <span className={`fc-baseline-label ${baselineStatus !== 'STABLE' ? 'fc-baseline-label--deviated' : ''}`}>
                            {baselineLabel}
                          </span>
                        </div>
                      )}
                      <div className="fc-item-tip">{cp.coachingTip}</div>
                      <div className="fc-item-limit">{cp.limitation}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
      </div>

      {/* 展开更多要点 */}
      {hiddenCount > 0 && !expanded && level !== 'ADVANCED' && (
        <button className="fc-expand-btn" onClick={() => setExpanded(true)}>
          展开全部 {analysis.checkpoints.length} 项要点（还有 {hiddenCount} 项）
        </button>
      )}
      {expanded && level !== 'ADVANCED' && (
        <button className="fc-expand-btn" onClick={() => setExpanded(false)}>
          收起，只看 {CHECKPOINT_LEVELS[level].length} 项核心要点
        </button>
      )}

      {/* 个人基线状态提示 */}
      {baseline && baseline.available && (
        <div className="fc-baseline-hint">
          个人基线已启用 · 基于 {baseline.sessionCount} 次训练 · {baseline.sessionCount >= 3 ? '基线稳定' : '训练满 3 次后基线更稳定'}
        </div>
      )}
      {(!baseline || !baseline.available) && (
        <div className="fc-baseline-hint">
          当前显示通用参考范围 · 训练满 3 次后自动启用个人基线对比
        </div>
      )}

      <div className="fc-notice">{analysis.notice}</div>
    </div>
  );
}
