import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useCallback, useEffect, useMemo } from 'react';
import { Layout } from '../components/layout/Layout';
import { StrokeList } from '../components/session/StrokeList';
import { MetricCard } from '../components/metrics/MetricCard';
import { PoseReplay } from '../components/pose/PoseReplay';
import { ForehandChecklist } from '../components/session/ForehandChecklist';
import { TrendChart, type TrendMetricConfig } from '../components/metrics/TrendChart';
import { useSessionStore } from '../hooks/useSessionStore';
import { usePoseReplay } from '../hooks/usePoseReplay';
import { useForehandAnalysis } from '../hooks/useForehandAnalysis';
import { loadSeedData } from '../data/loader';
import { loadUploadedSession, loadUploadedFrames } from './UploadPage';
import { explainForehandAnalysis, type ExplanationResponse } from '../services/aiExplanation';
import { buildPersonalBaseline, type PersonalBaseline } from '../services/personalBaseline';
import { analyzeForehand } from '../services/forehandAnalysis';
import { isAIAvailable } from '../config/ai';
import type { StrokeStatus, TrainingSession, PoseFrame, ForehandCheckpoint } from '../data/types';
import poseTemplate from '../data/seed/pose_replay_template.json';
import './SessionWorkspace.css';

/** 所有指标的趋势曲线配置 */
const TREND_METRICS: TrendMetricConfig[] = [
  { metricId: 'recoveryDurationMs', label: '回位时间', unit: 'ms', lowerIsBetter: true, extract: (s) => s.metrics.recoveryDurationMs },
  { metricId: 'followThroughCompleteness', label: '随挥完整度', unit: '', extract: (s) => s.metrics.followThroughCompleteness, referenceRange: { min: 0.6, max: 0.9 } },
  { metricId: 'kneeLoadAngleDeg', label: '膝部加载', unit: '°', extract: (s) => s.metrics.kneeLoadAngleDeg, referenceRange: { min: 70, max: 85 } },
  { metricId: 'separationProxyDeg', label: '肩髋分离', unit: '°', extract: (s) => s.metrics.separationProxyDeg, referenceRange: { min: 10, max: 20 } },
  { metricId: 'shoulderTurnProxyDeg', label: '肩部转体', unit: '°', extract: (s) => s.metrics.shoulderTurnProxyDeg, referenceRange: { min: 15, max: 30 } },
  { metricId: 'hipTurnProxyDeg', label: '髋部转体', unit: '°', extract: (s) => s.metrics.hipTurnProxyDeg },
  { metricId: 'loadDurationMs', label: '加载时长', unit: 'ms', extract: (s) => s.metrics.loadDurationMs },
  { metricId: 'forwardSwingDurationMs', label: '挥拍时长', unit: 'ms', lowerIsBetter: true, extract: (s) => s.metrics.forwardSwingDurationMs },
  { metricId: 'headStabilityScore', label: '头稳定性', unit: '', extract: (s) => s.metrics.headStabilityScore, referenceRange: { min: 0.7, max: 1 } },
  { metricId: 'kneeExtensionDeg', label: '膝部伸展', unit: '°', extract: (s) => s.metrics.kneeExtensionDeg, referenceRange: { min: 10, max: 35 } },
  { metricId: 'stanceWidthShoulderRatio', label: '站位宽度', unit: '', extract: (s) => s.metrics.stanceWidthShoulderRatio, referenceRange: { min: 1.0, max: 1.8 } },
  { metricId: 'nonDominantHandDistance', label: '非持拍手距离', unit: '', extract: (s) => s.metrics.nonDominantHandDistance, referenceRange: { min: 0.1, max: 0.4 } },
];

/** checkpoint category → pose frame stage 映射（证据对比直连） */
const CATEGORY_TO_STAGE: Record<string, string> = {
  PREPARATION: 'READY',
  LOADING: 'LOAD',
  SWING: 'FORWARD_SWING',
  CONTACT: 'PEAK_PROXY',
  FOLLOW_THROUGH: 'FOLLOW_THROUGH',
};

export function SessionWorkspace() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  // 检查是否为上传的 session
  const uploadedSession = useMemo(() => {
    if (sessionId === 'uploaded') {
      return loadUploadedSession();
    }
    return null;
  }, [sessionId]);

  const uploadedFrames = useMemo<PoseFrame[] | undefined>(() => {
    if (sessionId === 'uploaded') {
      return loadUploadedFrames() ?? undefined;
    }
    return undefined;
  }, [sessionId]);

  const data = loadSeedData();
  const sessions = uploadedSession
    ? [uploadedSession as TrainingSession, ...data.sessions]
    : data.sessions;

  const [activeSessionId, setActiveSessionId] = useState(sessionId ?? sessions[0].id);

  // URL 参数变化时同步本地状态
  useEffect(() => {
    if (sessionId && sessionId !== activeSessionId) {
      setActiveSessionId(sessionId);
    }
  }, [sessionId, activeSessionId]);

  const activeSessionData = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  const {
    strokes,
    validCount,
    totalCount,
    summary,
    selectedStroke,
    selectedStrokeId,
    setStrokeStatus,
    selectStroke,
  } = useSessionStore(activeSessionData);

  const pose = usePoseReplay(uploadedFrames);
  const forehandAnalysis = useForehandAnalysis(selectedStroke, uploadedFrames);

  // 个人基线：基于当前 session 中除选中击球外的有效 strokes 构建
  const personalBaseline = useMemo<PersonalBaseline>(() => {
    const poseFrames = uploadedFrames ?? (poseTemplate.frames as unknown as PoseFrame[]);
    // 收集当前 session 中除选中击球外的有效 strokes 的 checkpoints
    const allCheckpoints: ForehandCheckpoint[][] = [];
    for (const stroke of strokes) {
      if (stroke.userStatus !== 'VALID') continue;
      if (selectedStrokeId && stroke.id === selectedStrokeId) continue;
      try {
        const analysis = analyzeForehand(stroke.id, stroke.metrics, poseFrames);
        allCheckpoints.push(analysis.checkpoints);
      } catch {
        // 跳过分析失败的 stroke
      }
    }
    return buildPersonalBaseline(allCheckpoints, 1);
  }, [strokes, selectedStrokeId, uploadedFrames]);

  // AI 教练解读
  const [aiExplanation, setAiExplanation] = useState<ExplanationResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const handleGetAIExplanation = useCallback(async () => {
    if (!forehandAnalysis) return;
    setAiLoading(true);
    try {
      const result = await explainForehandAnalysis({
        strokeId: forehandAnalysis.strokeId,
        analysis: forehandAnalysis,
      });
      setAiExplanation(result);
    } catch {
      setAiExplanation({
        text: '解读生成失败，请稍后重试。',
        source: 'rule',
      });
    } finally {
      setAiLoading(false);
    }
  }, [forehandAnalysis]);

  // 切换击球时清除上一次的 AI 解读
  useEffect(() => {
    setAiExplanation(null);
  }, [selectedStrokeId]);

  const handleJumpToCategory = useCallback((category: string) => {
    const targetStage = CATEGORY_TO_STAGE[category];
    if (!targetStage) return;
    const frameIdx = pose.frames.findIndex((f) => f.stage === targetStage);
    if (frameIdx >= 0) {
      pose.goToFrame(frameIdx);
    }
  }, [pose]);

  const handleToggleStatus = useCallback(
    (strokeId: string, status: StrokeStatus) => {
      setStrokeStatus(strokeId, status);
    },
    [setStrokeStatus]
  );

  const handleSessionSwitch = useCallback(
    (id: string) => {
      setActiveSessionId(id);
      navigate(`/session/${id}`);
    },
    [navigate]
  );

  return (
    <Layout>
      <div className="workspace">
        {/* 顶部 Session 切换栏 */}
        <div className="workspace-topbar">
          <div className="workspace-sessions">
            {sessions.map((s) => (
              <button
                key={s.id}
                className={`brutal-btn small ${s.id === activeSessionId ? 'primary' : ''}`}
                onClick={() => handleSessionSwitch(s.id)}
              >
                {s.title}
              </button>
            ))}
          </div>
          <div className="workspace-stats">
            <span className="brutal-tag" style={{ background: 'var(--color-accent-green)', color: '#fff' }}>
              有效 {validCount}
            </span>
            <span className="brutal-tag">
              总计 {totalCount}
            </span>
            <Link to="/compare" className="brutal-btn small primary">
              对比 →
            </Link>
          </div>
        </div>

        {/* 质量状态 */}
        <div className="workspace-quality">
          <span className={`brutal-tag ${activeSessionData.quality.passed ? '' : ''}`}
            style={activeSessionData.quality.passed ? { background: 'var(--color-accent-green)', color: '#fff' } : { background: 'var(--color-danger)', color: '#fff' }}>
            {activeSessionData.quality.passed ? '质量通过' : '质量警告'}
          </span>
          <span className="workspace-quality-info">
            稳定性: {activeSessionData.quality.cameraStability.toFixed(2)} |
            可见度: {activeSessionData.quality.fullBodyVisibility.toFixed(2)} |
            置信度: {activeSessionData.quality.medianLandmarkConfidence.toFixed(2)}
          </span>
          {activeSessionData.quality.warnings.length > 0 && (
            <span className="workspace-quality-warn">
              ⚠️ {activeSessionData.quality.warnings.join(' · ')}
            </span>
          )}
        </div>

        {/* 三栏主工作区 */}
        <div className="workspace-main">
          <div className="workspace-left">
            <StrokeList
              strokes={strokes}
              selectedStrokeId={selectedStrokeId}
              onSelect={selectStroke}
              onToggleStatus={handleToggleStatus}
            />
          </div>

          <div className="workspace-center">
            <PoseReplay
              frames={pose.frames}
              currentFrame={pose.currentFrame}
              currentFrameIndex={pose.currentFrameIndex}
              totalFrames={pose.totalFrames}
              peakFrameIndex={pose.peakFrameIndex}
              progress={pose.progress}
              stageLabel={pose.stageLabel}
              onProgressChange={pose.setFrameByProgress}
            />
          </div>

          <div className="workspace-right">
            <MetricCard stroke={selectedStroke} />
            <ForehandChecklist
              analysis={forehandAnalysis}
              baseline={personalBaseline}
              onJumpToCategory={handleJumpToCategory}
            />

            {/* AI 教练解读 */}
            <div className="ai-coach">
              <div className="ai-coach-header">
                <span>AI 教练解读</span>
                {aiExplanation && (
                  <span className={`ai-coach-source ${aiExplanation.source}`}>
                    {aiExplanation.source === 'ai' ? 'DeepSeek' : '规则模板'}
                  </span>
                )}
              </div>

              {aiLoading && (
                <div className="ai-coach-loading">正在生成解读...</div>
              )}

              {!aiLoading && aiExplanation && (
                <>
                  <div className="ai-coach-text">{aiExplanation.text}</div>
                  {aiExplanation.confidenceTiers &&
                    (aiExplanation.confidenceTiers.high.length > 0 ||
                      aiExplanation.confidenceTiers.medium.length > 0 ||
                      aiExplanation.confidenceTiers.low.length > 0) && (
                      <div className="ai-coach-tiers">
                        {aiExplanation.confidenceTiers.high.length > 0 && (
                          <div className="ai-coach-tier ai-coach-tier--high">
                            <span className="ai-coach-tier-label">高置信度</span>
                            <span className="ai-coach-tier-items">
                              {aiExplanation.confidenceTiers.high.join('、')}
                            </span>
                          </div>
                        )}
                        {aiExplanation.confidenceTiers.medium.length > 0 && (
                          <div className="ai-coach-tier ai-coach-tier--medium">
                            <span className="ai-coach-tier-label">⚠️ 中置信度</span>
                            <span className="ai-coach-tier-items">
                              {aiExplanation.confidenceTiers.medium.join('、')}
                              <br />
                              <span style={{ fontSize: '10px' }}>初步观察，建议复测确认</span>
                            </span>
                          </div>
                        )}
                        {aiExplanation.confidenceTiers.low.length > 0 && (
                          <div className="ai-coach-tier ai-coach-tier--low">
                            <span className="ai-coach-tier-label">低置信度</span>
                            <span className="ai-coach-tier-items">
                              {aiExplanation.confidenceTiers.low.join('、')}
                              <br />
                              <span style={{ fontSize: '10px' }}>不建议据此下结论，建议重新拍摄</span>
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  {forehandAnalysis && forehandAnalysis.overallConfidence < 0.6 && (
                    <div className="ai-coach-disclaimer">
                      ⚠️ 整体置信度偏低（{forehandAnalysis.overallConfidence.toFixed(2)}），以上解读仅供参考
                    </div>
                  )}
                </>
              )}

              {!aiLoading && !aiExplanation && (
                <button
                  className="ai-coach-btn"
                  onClick={handleGetAIExplanation}
                  disabled={!forehandAnalysis}
                >
                  {isAIAvailable() ? '生成 AI 解读' : '生成解读（规则模式）'}
                </button>
              )}

              {!isAIAvailable() && !aiExplanation && (
                <div className="ai-coach-text" style={{ fontSize: '0.75rem', marginTop: '8px', color: 'var(--color-text-muted)' }}>
                  未配置 DeepSeek API Key，将使用规则模板。在 .env 中配置 VITE_DEEPSEEK_API_KEY 和 VITE_AI_ENABLED=true 可启用 AI。
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 底部 Session 指标概览 */}
        <div className="workspace-summary">
          <h3 className="workspace-summary-title">
            {activeSessionData.title} 指标概览
            <span className="workspace-summary-count">有效样本 {validCount}</span>
          </h3>
          <div className="workspace-summary-grid">
            {([
              { label: '回位时间', data: summary.recoveryDurationMs, unit: 'ms', lowerIsBetter: true },
              { label: '随挥完整度', data: summary.followThroughCompleteness, unit: '', lowerIsBetter: false },
              { label: '膝部加载', data: summary.kneeLoadAngleDeg, unit: '°', lowerIsBetter: false },
              { label: '肩髋分离', data: summary.separationProxyDeg, unit: '°', lowerIsBetter: false },
            ] as const).map((item) => (
              <div key={item.label} className="workspace-summary-item">
                <div className="workspace-summary-label">{item.label}</div>
                <div className="workspace-summary-value">
                  {item.data.median.toFixed(item.unit === '' ? 2 : 0)}
                  {item.unit && <span className="workspace-summary-unit">{item.unit}</span>}
                </div>
                <div className="workspace-summary-range">
                  Q1: {item.data.q1.toFixed(1)} — Q3: {item.data.q3.toFixed(1)}
                </div>
                <div className="workspace-summary-conf">
                  置信度 {item.data.confidence.toFixed(2)}
                </div>
              </div>
            ))}
          </div>
          <div className="workspace-summary-disclaimer">
            ⚠️ 以上指标为基于二维视频的代理值，仅用于个人纵向比较，不是真实三维测量数据。
          </div>
        </div>

        {/* 指标趋势曲线 */}
        <TrendChart
          strokes={strokes}
          selectedStrokeId={selectedStrokeId}
          metrics={TREND_METRICS}
          onSelectStroke={selectStroke}
        />
      </div>
    </Layout>
  );
}