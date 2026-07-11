import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import './HomePage.css';

export function HomePage() {
  return (
    <Layout>
      <div className="home">
        <section className="home-hero">
          <div className="home-tagline">一拍一成长</div>
          <h1 className="home-title">
            看见你的<span className="home-highlight">每一次</span>进步
          </h1>
          <p className="home-subtitle">
            自动整理固定机位正手训练中的候选击球，用可解释的个人指标比较两次训练，展示最能够证明变化的前后证据。
          </p>
          <div className="home-actions">
            <Link to="/session/session-baseline" className="brutal-btn primary">
              体验示例球员
            </Link>
            <Link to="/setup" className="brutal-btn">
              上传自己的视频（实验性）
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
          <h2 className="home-section-title">核心功能</h2>
          <p className="home-section-desc">从训练到对比，完整闭环</p>
          <div className="home-cards">
            {[
              { icon: '🔍', title: '候选击球识别', desc: '自动整理训练中的正手击球片段，支持标记有效或排除误检' },
              { icon: '📊', title: '个人指标分布', desc: '展示四项指标的中位数、离散度和置信度，不输出单一总分' },
              { icon: '🔄', title: '前后对比', desc: '同步对比两次训练，自动选择三组最能说明变化的前后证据' },
              { icon: '🎯', title: '训练卡', desc: '基于确定性规则生成下一次训练重点，包含可测量目标' },
            ].map((card) => (
              <div key={card.title} className="home-card">
                <div className="home-card-icon">{card.icon}</div>
                <h3>{card.title}</h3>
                <p>{card.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="home-section">
          <div className="home-boundary">
            <h3>⚠️ 科学边界</h3>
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
    </Layout>
  );
}