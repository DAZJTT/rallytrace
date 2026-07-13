/**
 * 页面渲染测试：验证所有页面组件能正常渲染无白屏
 */
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HomePage } from '../pages/HomePage';
import { SetupGuide } from '../pages/SetupGuide';
import { SessionWorkspace } from '../pages/SessionWorkspace';
import { ComparePage } from '../pages/ComparePage';
import { TrainingCardPage } from '../pages/TrainingCardPage';

// Mock 示例球员骨架预提取，避免测试中触发真实 MediaPipe 加载
vi.mock('../services/samplePoseCache', () => ({
  getSamplePoseFrames: vi.fn().mockResolvedValue([]),
  isSamplePoseCached: vi.fn().mockReturnValue(true),
  clearSamplePoseCache: vi.fn(),
}));

// Mock poseExtraction，避免 MediaPipe wasm 加载
vi.mock('../services/poseExtraction', () => ({
  extractPoseFrames: vi.fn().mockResolvedValue([]),
  initPoseLandmarker: vi.fn().mockResolvedValue({}),
  disposePoseLandmarker: vi.fn(),
}));

function renderWithRouter(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/setup" element={<SetupGuide />} />
        <Route path="/session/:sessionId" element={<SessionWorkspace />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/training-card" element={<TrainingCardPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('页面渲染测试', () => {
  describe('HomePage', () => {
    it('应渲染首页标题和核心内容', () => {
      const { getAllByText, container } = renderWithRouter('/');
      // "一拍一成长" 出现在 tagline 和 footer
      expect(getAllByText(/一拍一成长/).length).toBeGreaterThan(0);
      // "看见你的每一次进步" 被 span 分割，用正则匹配
      expect(getAllByText(/看见你的.*进步/).length).toBeGreaterThan(0);
      expect(getAllByText('拍摄规范').length).toBeGreaterThan(0);
      expect(getAllByText(/科学边界/).length).toBeGreaterThan(0);
      expect(container.querySelector('.home')).toBeInTheDocument();
    });

    it('应包含导航链接', () => {
      const { getAllByText } = renderWithRouter('/');
      expect(getAllByText('体验示例球员').length).toBeGreaterThan(0);
      expect(getAllByText(/拍摄引导|开始拍摄/).length).toBeGreaterThan(0);
    });
  });

  describe('SetupGuide', () => {
    it('应渲染拍摄引导页面', () => {
      const { getAllByText, container } = renderWithRouter('/setup');
      // "拍摄引导" 出现在 Layout nav 和页面标题
      expect(getAllByText('拍摄引导').length).toBeGreaterThanOrEqual(1);
      expect(getAllByText('后侧约 45°').length).toBeGreaterThan(0);
      expect(getAllByText('固定三脚架，不跟拍').length).toBeGreaterThan(0);
      expect(container.querySelector('.setup')).toBeInTheDocument();
    });
  });

  describe('SessionWorkspace', () => {
    it('应渲染基线 session 工作台', () => {
      const { getAllByText, container } = renderWithRouter('/session/session-baseline');
      expect(getAllByText('第 1 周基线').length).toBeGreaterThan(0);
      expect(container.querySelector('.workspace')).toBeInTheDocument();
      // 质量状态
      expect(getAllByText('质量通过').length).toBeGreaterThan(0);
    });

    it('应渲染复测 session 工作台', () => {
      const { getAllByText } = renderWithRouter('/session/session-current');
      expect(getAllByText('第 4 周复测').length).toBeGreaterThan(0);
    });

    it('应包含指标概览区域', () => {
      const { getAllByText } = renderWithRouter('/session/session-baseline');
      expect(getAllByText('回位时间').length).toBeGreaterThan(0);
      expect(getAllByText('随挥完整度').length).toBeGreaterThan(0);
      expect(getAllByText('膝部加载').length).toBeGreaterThan(0);
      expect(getAllByText('肩髋分离').length).toBeGreaterThan(0);
    });
  });

  describe('ComparePage', () => {
    it('应渲染对比页面', () => {
      const { getAllByText, container } = renderWithRouter('/compare');
      // "前后对比" 出现在 Layout nav 和页面标题
      expect(getAllByText(/前后对比/).length).toBeGreaterThan(0);
      expect(getAllByText('正手技术要点对比').length).toBeGreaterThan(0);
      expect(getAllByText('三组证据对比').length).toBeGreaterThan(0);
      expect(getAllByText('下一次训练卡').length).toBeGreaterThan(0);
      expect(container.querySelector('.compare')).toBeInTheDocument();
    });

    it('应显示指标对比卡片', () => {
      const { getAllByText } = renderWithRouter('/compare');
      expect(getAllByText('基线').length).toBeGreaterThan(0);
      expect(getAllByText('复测').length).toBeGreaterThan(0);
    });
  });

  describe('TrainingCardPage', () => {
    it('应渲染训练卡页面', () => {
      const { getAllByText, container } = renderWithRouter('/training-card');
      expect(getAllByText('下一次训练卡').length).toBeGreaterThan(0);
      expect(getAllByText('选择理由').length).toBeGreaterThan(0);
      expect(getAllByText('当前证据').length).toBeGreaterThan(0);
      expect(getAllByText(/限制说明/).length).toBeGreaterThan(0);
      expect(container.querySelector('.training')).toBeInTheDocument();
    });

    it('应包含训练元信息', () => {
      const { getAllByText } = renderWithRouter('/training-card');
      expect(getAllByText('目标行为').length).toBeGreaterThan(0);
      expect(getAllByText('可测量条件').length).toBeGreaterThan(0);
      expect(getAllByText('建议样本数').length).toBeGreaterThan(0);
      expect(getAllByText('拍摄要求').length).toBeGreaterThan(0);
    });
  });
});
