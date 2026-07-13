import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { FloatingNav } from '../components/layout/FloatingNav';
import { loadTrainingFocus, type SavedTrainingFocus } from '../services/trainingFocusStore';
import './HomePage.css';

/** SVG 图标集 — 替代 emoji，统一视觉风格 */
const Icons = {
  pin: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 2 L12 14 M8 14 L16 14 L14 20 L10 20 Z" strokeLinejoin="round" />
    </svg>
  ),
  search: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <circle cx="11" cy="11" r="7" /><path d="M21 21 L16 16" strokeLinecap="round" />
    </svg>
  ),
  chart: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M3 21 L3 3 M3 21 L21 21 M7 17 L7 13 M12 17 L12 9 M17 17 L17 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  compare: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M7 3 L7 21 M17 3 L17 21 M3 8 L7 4 L11 8 M21 16 L17 20 L13 16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  target: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M3 7 L7 7 L9 4 L15 4 L17 7 L21 7 L21 19 L3 19 Z" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  upload: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 4 L12 16 M7 9 L12 4 L17 9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 16 L4 20 L20 20 L20 16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  warning: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 3 L22 20 L2 20 Z" strokeLinejoin="round" /><path d="M12 10 L12 15" strokeLinecap="round" /><circle cx="12" cy="17.5" r="1" fill="currentColor" />
    </svg>
  ),
};

export function HomePage() {
  const [pendingFocus, setPendingFocus] = useState<SavedTrainingFocus | null>(null);

  useEffect(() => {
    setPendingFocus(loadTrainingFocus());
  }, []);

  return (
    <Layout>
      <div className="home">
        {/* 上次训练重点提示 */}
        {pendingFocus && (
          <div className="home-focus-banner">
            <div className="home-focus-banner-header">
              <span className="home-focus-banner-icon" aria-hidden="true">{Icons.pin}</span>
              <span className="home-focus-banner-title">上次训练重点待对照</span>
            </div>
            <div className="home-focus-banner-body">
              <strong>{pendingFocus.title}</strong>
              <p>{pendingFocus.instruction}</p>
            </div>
            <div className="home-focus-banner-actions">
              <Link to="/upload" className="brutal-btn primary small">
                上传视频对照检查
              </Link>
              <Link to="/session/session-baseline" className="brutal-btn small">
                先看示例
              </Link>
            </div>
          </div>
        )}

        <section className="home-hero">
          <div className="home-tagline">一拍一成长</div>
          <h1 className="home-title">
            看见你的<span className="home-highlight">每一次</span>进步
          </h1>
          <p className="home-subtitle">
            自动整理固定机位正手训练中的候选击球，用可解释的个人指标比较两次训练，展示最能够证明变化的前后证据。
          </p>
          <div className="home-actions">
            <Link to="/setup" className="brutal-btn primary">
              开始拍摄引导
            </Link>
            <Link to="/session/session-baseline" className="brutal-btn">
              体验示例球员
            </Link>
          </div>
        </section>

        <div className="home-divider" />

        <section className="home-section">
          <h2 className="home-section-title">拍摄规范</h2>
          <p className="home-section-desc">为保证分析质量，请按以下规范拍摄训练视频</p>
          <div className="home-steps">
            {[
              { num: 1, title: '后侧约 45°', desc: '手机架设在球员后侧约 45° 位置' },
              { num: 2, title: '全身入镜', desc: '确保全身和完整挥拍范围在画面内' },
              { num: 3, title: '固定机位', desc: '使用三脚架固定，不跟拍不移动' },
              { num: 4, title: '保持一致', desc: '每次复测尽量保持同一位置和条件' },
            ].map((step) => (
              <div key={step.num} className="home-step">
                <div className="home-step-num">{step.num}</div>
                <h4>{step.title}</h4>
                <p>{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="home-section">
          <h2 className="home-section-title">训练流程</h2>
          <p className="home-section-desc">引导拍摄 → 上传视频 → 时间线对比 → 训练计划</p>
          <div className="home-cards">
            {[
              { to: '/setup', icon: Icons.camera, title: '拍摄引导', desc: '学习如何正确拍摄训练视频，确保机位和条件一致，保证分析质量' },
              { to: '/upload', icon: Icons.upload, title: '上传视频', desc: '上传训练视频，浏览器本地处理，自动提取击球并计算指标' },
              { to: '/timeline', icon: Icons.chart, title: '训练时间线', desc: '查看历史趋势和前后对比，追踪个人纵向变化，不与职业对标' },
              { to: '/training-card', icon: Icons.target, title: '训练计划', desc: '基于规则生成训练重点和可测量目标，支持 AI 追问训练问题' },
            ].map((card) => (
              <Link key={card.title} to={card.to} className="home-card">
                <div className="home-card-icon" aria-hidden="true">{card.icon}</div>
                <h3>{card.title}</h3>
                <p>{card.desc}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className="home-section">
          <div className="home-boundary">
            <h3 className="home-boundary-title">
              <span className="home-boundary-icon" aria-hidden="true">{Icons.warning}</span>
              科学边界
            </h3>
            <div className="home-boundary-grid">
              <div className="home-boundary-item ok">只分析固定机位、单人、正手训练</div>
              <div className="home-boundary-item ok">只做同一个人的纵向比较</div>
              <div className="home-boundary-item ok">显示指标分布，不输出单一总分</div>
              <div className="home-boundary-item ok">低置信度指标有明显说明</div>
              <div className="home-boundary-item no">不输出球速、旋转、拍面角</div>
              <div className="home-boundary-item no">不做伤病诊断</div>
              <div className="home-boundary-item no">不与职业运动员比较</div>
              <div className="home-boundary-item no">不承诺三维动作捕捉精度</div>
            </div>
          </div>
        </section>

        <footer className="home-footer">
          RallyTrace 一拍一成长 · 初赛 Demo · 仅用于个人纵向比较
        </footer>
      </div>
      <FloatingNav nextTo="/setup" nextLabel="拍摄引导" />
    </Layout>
  );
}