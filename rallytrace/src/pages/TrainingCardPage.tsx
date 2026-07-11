import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { loadSeedData } from '../data/loader';
import { selectNextTrainingFocus, selectTopTrainingFocuses } from '../services/training';
import './TrainingCardPage.css';

export function TrainingCardPage() {
  const data = loadSeedData();
  const { sessions, comparison } = data;
  const baseline = sessions[0];
  const current = sessions[1];

  const focus = useMemo(
    () => selectNextTrainingFocus(baseline, current),
    [baseline, current]
  );

  const topFocuses = useMemo(
    () => selectTopTrainingFocuses(baseline, current, 3),
    [baseline, current]
  );

  // 本地勾选状态（今日3件事完成情况）
  const [checked, setChecked] = useState<boolean[]>(() => topFocuses.map(() => false));
  const completedCount = checked.filter(Boolean).length;

  return (
    <Layout>
      <div className="training">
        <h1 className="training-title">下一次训练卡</h1>

        {/* 今日 3 件事聚焦强化 */}
        <section className="training-top3">
          <div className="training-top3-header">
            <h2 className="training-top3-title">🎯 今日 3 件事</h2>
            <span className="training-top3-progress">
              已完成 {completedCount}/{topFocuses.length}
            </span>
          </div>
          <p className="training-top3-hint">
            一次训练只聚焦以下 3 件事，完成一项勾选一项。新手切忌一次改太多。
          </p>
          <ol className="training-top3-list">
            {topFocuses.map((item, idx) => (
              <li
                key={item.metricId}
                className={`training-top3-item ${checked[idx] ? 'checked' : ''} ${item.improved ? 'improved' : 'focus'}`}
              >
                <label className="training-top3-label">
                  <input
                    type="checkbox"
                    checked={checked[idx]}
                    onChange={(e) => {
                      setChecked((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)));
                    }}
                  />
                  <span className="training-top3-num">{idx + 1}</span>
                  <span className="training-top3-name">{item.title}</span>
                  <span className={`brutal-tag ${item.improved ? 'tag-stable' : 'tag-focus'}`}>
                    {item.improved ? '巩固' : '重点'}
                  </span>
                </label>
                <div className="training-top3-instruction">{item.instruction}</div>
                <div className="training-top3-reason">
                  {item.reason}（变化 {item.changePercent > 0 ? '+' : ''}{item.changePercent.toFixed(1)}%）
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="training-card">
          <div className="training-card-badge">
            <span className="brutal-tag" style={{ background: 'var(--color-accent)', color: '#fff' }}>
              {focus.title}
            </span>
          </div>

          <div className="training-card-instruction">
            {focus.instruction}
          </div>

          <div className="training-card-meta">
            <div className="training-card-meta-item">
              <span className="training-card-meta-label">目标行为</span>
              <span className="training-card-meta-value">击球后回到准备姿势</span>
            </div>
            <div className="training-card-meta-item">
              <span className="training-card-meta-label">可测量条件</span>
              <span className="training-card-meta-value">8 次正手中达到目标</span>
            </div>
            <div className="training-card-meta-item">
              <span className="training-card-meta-label">建议样本数</span>
              <span className="training-card-meta-value">10 次正手</span>
            </div>
            <div className="training-card-meta-item">
              <span className="training-card-meta-label">拍摄要求</span>
              <span className="training-card-meta-value">后侧约 45°，固定机位</span>
            </div>
          </div>

          <div className="training-card-reason">
            <h3>选择理由</h3>
            <p>{focus.reason}</p>
          </div>

          <div className="training-card-evidence">
            <h3>当前证据</h3>
            <div className="training-card-evidence-grid">
              {comparison.evidence.map((ev) => (
                <div key={ev.metricId} className="training-card-evidence-item">
                  <span className="brutal-tag" style={{
                    background: ev.status === 'STABLE_IMPROVEMENT' ? 'var(--color-accent-green)' :
                      ev.status === 'POSSIBLE_IMPROVEMENT' ? 'var(--color-accent-yellow)' :
                      'var(--color-text-muted)',
                    color: '#fff'
                  }}>
                    {ev.status === 'STABLE_IMPROVEMENT' ? '稳定改善' :
                     ev.status === 'POSSIBLE_IMPROVEMENT' ? '可能改善' : '无明显变化'}
                  </span>
                  <p>{ev.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="training-card-limits">
            <h3>⚠️ 限制说明</h3>
            <ul>
              <li>仅适用于相同机位下的个人纵向比较</li>
              <li>不输出球速、旋转、拍面角、真实触球时刻</li>
              <li>不做伤病诊断或职业相似度比较</li>
              <li>所有指标为基于二维视频的代理值</li>
            </ul>
          </div>
        </div>

        <div className="training-actions">
          <Link to="/compare" className="brutal-btn">
            ← 返回对比
          </Link>
          <Link to="/session/session-current" className="brutal-btn primary">
            去训练
          </Link>
        </div>
      </div>
    </Layout>
  );
}
