import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { FloatingNav } from '../components/layout/FloatingNav';
import { CaptureCalibrator } from '../components/setup/CaptureCalibrator';
import './SetupGuide.css';

export function SetupGuide() {
  return (
    <Layout>
      <div className="setup">
        <h1 className="setup-title">拍摄引导</h1>
        <p className="setup-desc">为保证分析质量，请严格按以下规范拍摄训练视频</p>

        <div className="setup-steps">
          {[
            { num: 1, title: '后侧约 45° 或正侧面', desc: '手机架设在球员后侧约 45° 或正侧面位置，确保能看到完整挥拍轨迹', img: (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 21 L21 21 L3 3 Z" />
                <path d="M7 17 L11 17" />
              </svg>
            ) },
            { num: 2, title: '全身和挥拍范围入镜', desc: '从头部到脚底，以及球拍完整挥动范围全部在画面内', img: (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="7" r="4" />
                <path d="M4 21 C4 16 7 14 12 14 C17 14 20 16 20 21" />
              </svg>
            ) },
            { num: 3, title: '固定三脚架，不跟拍', desc: '使用三脚架或稳定支撑物固定手机，拍摄过程中不移动、不跟随', img: (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="7" y="2" width="10" height="20" rx="2" />
                <line x1="11" y1="18" x2="13" y2="18" />
              </svg>
            ) },
            { num: 4, title: '每次尽量保持同一位置和喂球条件', desc: '复测时使用相同的机位、高度、角度和喂球方式，确保可比较', img: '' },
          ].map((step) => (
            <div key={step.num} className="setup-step">
              <div className="setup-step-num">{step.num}</div>
              <div className="setup-step-content">
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
              <div className="setup-step-icon">{step.img}</div>
            </div>
          ))}
        </div>

        {/* 实时拍摄质量检测 */}
        <div className="setup-calibrator-section">
          <h2 className="setup-section-title">实时拍摄质量检测</h2>
          <p className="setup-section-desc">
            开启摄像头预览，系统将实时检测人体入镜、占比、光线亮度，确保拍摄质量达标后再开始录制。
          </p>
          <CaptureCalibrator />
        </div>

        <div className="setup-notice">
          <h3>重要提示</h3>
          <ul>
            <li>只分析固定机位、单人、正手训练</li>
            <li>不适用于正式比赛全场、多人同框、手持跟拍</li>
            <li>同一机位的两次训练才能进行前后对比</li>
            <li>所有分析基于二维视频的代理指标，不是真实三维测量</li>
          </ul>
        </div>

        <div className="setup-actions">
          <Link to="/upload" className="brutal-btn primary">
            我已了解，去上传视频
          </Link>
          <Link to="/session/session-baseline" className="brutal-btn">
            查看示例球员
          </Link>
          <Link to="/" className="brutal-btn">
            ← 返回首页
          </Link>
        </div>
      </div>
      <FloatingNav prevTo="/" prevLabel="首页" nextTo="/upload" nextLabel="上传视频" />
    </Layout>
  );
}
