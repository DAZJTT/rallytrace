import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useCallback, useEffect, useMemo } from 'react';
import { Layout } from '../components/layout/Layout';
import { FloatingNav } from '../components/layout/FloatingNav';
import { MobileActionBar } from '../components/layout/MobileActionBar';
import { StrokeList } from '../components/session/StrokeList';
import { MetricCard } from '../components/metrics/MetricCard';
import { SkillRadar } from '../components/metrics/SkillRadar';
import { PoseReplay } from '../components/pose/PoseReplay';
import { ForehandChecklist } from '../components/session/ForehandChecklist';
import { TrendChart, type TrendMetricConfig } from '../components/metrics/TrendChart';
import { ConsistencyHeatmap } from '../components/metrics/ConsistencyHeatmap';
import { useSessionStore } from '../hooks/useSessionStore';
import { usePoseReplay } from '../hooks/usePoseReplay';
import { useForehandAnalysis } from '../hooks/useForehandAnalysis';
import { loadSeedData } from '../data/loader';
import { loadUploadedSession, loadUploadedFrames } from './UploadPage';
import { getStoredVideoUrl } from '../services/videoStore';
import { getSampleProcessResult, type SampleProcessResult } from '../services/samplePoseCache';
import { explainForehandAnalysis, type ExplanationResponse } from '../services/aiExplanation';
import { buildPersonalBaseline, type PersonalBaseline } from '../services/personalBaseline';
import { analyzeForehand } from '../services/forehandAnalysis';
import { loadTrainingFocus, clearTrainingFocus, type SavedTrainingFocus } from '../services/trainingFocusStore';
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

  // 示例球员视频预提取：首次访问时从正式测试视频完整处理，结果缓存
  // 上传视频走 uploadedFrames；示例球员走 sampleResult（含 frames+strokes+metrics+quality）
  const isSampleSession = sessionId !== 'uploaded';
  const [sampleResult, setSampleResult] = useState<SampleProcessResult | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSampleSession) return;
    if (sampleResult) return;
    // 测试环境跳过（避免触发真实 MediaPipe 加载）
    if (import.meta.env.MODE === 'test') return;
    setSampleLoading(true);
    setSampleError(null);
    getSampleProcessResult()
      .then((result) => setSampleResult(result))
      .catch((e) => setSampleError(e instanceof Error ? e.message : '视频处理失败'))
      .finally(() => setSampleLoading(false));
  }, [isSampleSession, sampleResult]);

  // 视频URL：上传视频用内存 Object URL，示例球员用 seed 中的 videoUrl
  // 注意：activeSessionData 在下方定义，这里先用 uploadedVideoUrl 占位，
  // 实际 seed videoUrl 在 render 时通过 activeSessionData.videoUrl 传入
  const uploadedVideoUrl = useMemo(() => {
    if (sessionId === 'uploaded') {
      return getStoredVideoUrl();
    }
    return null;
  }, [sessionId]);

  // 缓存 seed data，避免每次渲染都重新 parse 导致引用变化
  // （loadSeedData 每次返回新对象，会触发 useSessionStore 的 useEffect 无限更新）
  const data = useMemo(() => loadSeedData(), []);
  const sessions = useMemo(
    () => (uploadedSession ? [uploadedSession as TrainingSession, ...data.sessions] : data.sessions),
    [data, uploadedSession]
  );

  const [activeSessionId, setActiveSessionId] = useState(sessionId ?? sessions[0].id);

  // URL 参数变化时同步本地状态
  useEffect(() => {
    if (sessionId && sessionId !== activeSessionId) {
      setActiveSessionId(sessionId);
    }
  }, [sessionId, activeSessionId]);

  const activeSessionData = sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  // 示例球员：用真实视频提取的 strokes/quality 覆盖 seed data
  // 这样击球数、指标、质量评估都基于真实视频
  const effectiveSessionData: TrainingSession | null = useMemo(() => {
    if (!activeSessionData) return null;
    if (isSampleSession && sampleResult) {
      return {
        ...activeSessionData,
        strokes: sampleResult.strokes,
        quality: sampleResult.quality,
      };
    }
    return activeSessionData;
  }, [activeSessionData, isSampleSession, sampleResult]);

  // 视频URL：上传视频用内存 Object URL，示例球员用 seed 中的 videoUrl
  const videoUrlForReplay = uploadedVideoUrl ?? activeSessionData?.videoUrl ?? null;

  const {
    strokes,
    validCount,
    totalCount,
    summary,
    selectedStroke,
    selectedStrokeId,
    setStrokeStatus,
    selectStroke,
  } = useSessionStore(effectiveSessionData ?? activeSessionData);

  // 回放用骨架帧：优先上传视频提取的帧 → 示例球员预提取帧 → 模板回退
  const sampleFrames = sampleResult?.frames ?? null;
  const replayFrames = uploadedFrames ?? sampleFrames ?? undefined;

  const pose = usePoseReplay(replayFrames);
  const forehandAnalysis = useForehandAnalysis(selectedStroke, replayFrames);

  // 个人基线：基于当前 session 中除选中击球外的有效 strokes 构建
  const personalBaseline = useMemo<PersonalBaseline>(() => {
    const poseFrames = replayFrames ?? (poseTemplate.frames as unknown as PoseFrame[]);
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
  }, [strokes, selectedStrokeId, replayFrames]);

  // AI 教练解读
  const [aiExplanation, setAiExplanation] = useState<ExplanationResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // 上次训练重点（localStorage 读取）
  const [trainingFocus, setTrainingFocus] = useState<SavedTrainingFocus | null>(null);
  useEffect(() => {
    setTrainingFocus(loadTrainingFocus());
  }, []);

  // 底部视图切换：趋势 vs 一致性
  const [bottomView, setBottomView] = useState<'trend' | 'consistency'>('trend');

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
        <h1 className="workspace-visually-hidden">分析结果</h1>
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
            <span className="brutal-tag" style={{ background: 'var(--status-success)', color: 'var(--color-text-inverse)' }}>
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
            style={activeSessionData.quality.passed ? { background: 'var(--status-success)', color: 'var(--color-text-inverse)' } : { background: 'var(--status-danger)', color: 'var(--color-text-inverse)' }}>
            {activeSessionData.quality.passed ? '质量通过' : '质量警告'}
          </span>
          <span className="workspace-quality-info">
            稳定性: {activeSessionData.quality.cameraStability.toFixed(2)} |
            可见度: {activeSessionData.quality.fullBodyVisibility.toFixed(2)} |
            置信度: {activeSessionData.quality.medianLandmarkConfidence.toFixed(2)}
          </span>
          {activeSessionData.quality.warnings.length > 0 && (
            <span className="workspace-quality-warn">
              {activeSessionData.quality.warnings.join(' · ')}
            </span>
          )}
        </div>

        {/* 上次训练重点横幅 */}
        {trainingFocus && (
          <div className="workspace-focus-banner">
            <div className="workspace-focus-banner-header">
              <span>本次训练重点</span>
              <button
                className="workspace-focus-banner-close"
                onClick={() => {
                  clearTrainingFocus();
                  setTrainingFocus(null);
                }}
                title="完成对照，清除重点"
              >
                ✓ 完成对照
              </button>
            </div>
            <div className="workspace-focus-banner-body">
              <strong>{trainingFocus.title}</strong>
              <p>{trainingFocus.instruction}</p>
              <div className="workspace-focus-banner-focuses">
                {trainingFocus.topFocuses.map((f, i) => (
                  <span key={i} className={`brutal-tag small ${f.improved ? 'tag-stable' : 'tag-focus'}`}>
                    {f.improved ? '巩固' : '重点'}: {f.title.replace(/^(巩固|聚焦)/, '')}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 纵向主工作区：击球列表 → 视频 → AI解读 → 雷达图 → 指标 → 技术要点 */}
        <div className="workspace-main workspace-main-vertical">
          {/* 击球列表 */}
          <StrokeList
            strokes={strokes}
            selectedStrokeId={selectedStrokeId}
            onSelect={selectStroke}
            onToggleStatus={handleToggleStatus}
          />

          {/* 视频骨架叠加（占满宽度） */}
          {sampleLoading && (
            <div className="workspace-pose-loading">
              <div className="workspace-pose-loading-spinner" />
              <span>正在分析示例视频...</span>
              <span className="workspace-pose-loading-hint">提取骨架 + 检测击球 + 计算指标，首次约需 10-30 秒</span>
            </div>
          )}
          {sampleError && (
            <div className="workspace-pose-loading workspace-pose-error">
              <span>骨架提取失败：{sampleError}</span>
              <button
                className="brutal-btn small"
                onClick={() => { setSampleResult(null); setSampleError(null); }}
              >
                重试
              </button>
            </div>
          )}
          {!sampleLoading && !sampleError && (
            <PoseReplay
              frames={pose.frames}
              currentFrame={pose.currentFrame}
              currentFrameIndex={pose.currentFrameIndex}
              totalFrames={pose.totalFrames}
              peakFrameIndex={pose.peakFrameIndex}
              progress={pose.progress}
              stageLabel={pose.stageLabel}
              isPlaying={pose.isPlaying}
              onProgressChange={pose.setFrameByProgress}
              onTogglePlay={pose.togglePlay}
              onStepBackward={pose.stepBackward}
              onStepForward={pose.stepForward}
              videoUrl={videoUrlForReplay}
            />
          )}

          {/* AI 教练解读（视频正下方，作为总结） */}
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
                          <span className="ai-coach-tier-label">中置信度</span>
                          <span className="ai-coach-tier-items">
                            {aiExplanation.confidenceTiers.medium.join('、')}
                            <br />
                            <span className="ai-coach-tier-hint">初步观察，建议复测确认</span>
                          </span>
                        </div>
                      )}
                      {aiExplanation.confidenceTiers.low.length > 0 && (
                        <div className="ai-coach-tier ai-coach-tier--low">
                          <span className="ai-coach-tier-label">低置信度</span>
                          <span className="ai-coach-tier-items">
                            {aiExplanation.confidenceTiers.low.join('、')}
                            <br />
                            <span className="ai-coach-tier-hint">不建议据此下结论，建议重新拍摄</span>
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                {forehandAnalysis && forehandAnalysis.overallConfidence < 0.6 && (
                  <div className="ai-coach-disclaimer">
                    整体置信度偏低（{forehandAnalysis.overallConfidence.toFixed(2)}），以上解读仅供参考
                  </div>
                )}
                {/* 生成训练计划按钮 */}
                <div className="ai-coach-actions">
                  <button
                    className="brutal-btn primary"
                    onClick={() => {
                      // 保存分析上下文到 sessionStorage，供训练计划页 AI 生成使用
                      if (forehandAnalysis) {
                        try {
                          sessionStorage.setItem(
                            'rallytrace_analysis_context',
                            JSON.stringify({
                              checkpoints: forehandAnalysis.checkpoints,
                              overallConfidence: forehandAnalysis.overallConfidence,
                              strokeId: forehandAnalysis.strokeId,
                            })
                          );
                        } catch {
                          // sessionStorage 不可用时忽略
                        }
                      }
                      navigate('/training-card');
                    }}
                  >
                    生成训练计划 →
                  </button>
                </div>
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
              <div className="ai-coach-text ai-coach-hint">
                未配置 DeepSeek API Key，将使用规则模板。在 .env 中配置 VITE_DEEPSEEK_API_KEY 和 VITE_AI_ENABLED=true 可启用 AI。
              </div>
            )}
          </div>

          {/* 技术要点雷达图（一眼看出各子项水平） */}
          <SkillRadar analysis={forehandAnalysis} />

          {/* 指标卡片 */}
          <MetricCard stroke={selectedStroke} />

          {/* 正手技术要点（详细分析） */}
          <ForehandChecklist
            analysis={forehandAnalysis}
            baseline={personalBaseline}
            onJumpToCategory={handleJumpToCategory}
          />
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
            以上指标为基于二维视频的代理值，仅用于个人纵向比较，不是真实三维测量数据。
          </div>
        </div>

        {/* 底部视图切换：趋势 vs 一致性 */}
        <div className="workspace-bottom-toggle">
          <button
            className={`brutal-btn small ${bottomView === 'trend' ? 'primary' : ''}`}
            onClick={() => setBottomView('trend')}
          >
            指标趋势
          </button>
          <button
            className={`brutal-btn small ${bottomView === 'consistency' ? 'primary' : ''}`}
            onClick={() => setBottomView('consistency')}
          >
            一致性热力图
          </button>
        </div>

        {/* 指标趋势曲线 */}
        {bottomView === 'trend' && (
          <TrendChart
            strokes={strokes}
            selectedStrokeId={selectedStrokeId}
            metrics={TREND_METRICS}
            onSelectStroke={selectStroke}
          />
        )}

        {/* 一致性热力图 */}
        {bottomView === 'consistency' && (
          <ConsistencyHeatmap
            strokes={strokes}
            selectedStrokeId={selectedStrokeId}
            onSelectStroke={selectStroke}
          />
        )}
      </div>
      <MobileActionBar>
        <Link to="/compare" className="brutal-btn primary">
          对比 →
        </Link>
      </MobileActionBar>
      <FloatingNav prevTo="/upload" prevLabel="上传视频" nextTo="/training-card" nextLabel="训练计划" />
    </Layout>
  );
}