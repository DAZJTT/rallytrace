import { useMemo, useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { FloatingNav } from '../components/layout/FloatingNav';
import { MobileActionBar } from '../components/layout/MobileActionBar';
import { loadSeedData } from '../data/loader';
import { selectNextTrainingFocus, selectTopTrainingFocuses } from '../services/training';
import { saveTrainingFocus } from '../services/trainingFocusStore';
import { chatWithAI, generateTrainingPlan, type ChatMessage, type TrainingPlanResponse } from '../services/aiExplanation';
import { isAIAvailable } from '../config/ai';
import type { ForehandAnalysisResult, ForehandCheckpoint } from '../data/types';
import './TrainingCardPage.css';

/** 从 sessionStorage 读取分析上下文（由 SessionWorkspace 跳转时保存） */
function loadAnalysisContext(): ForehandAnalysisResult | null {
  try {
    const raw = sessionStorage.getItem('rallytrace_analysis_context');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.checkpoints && typeof parsed.overallConfidence === 'number') {
      return {
        strokeId: parsed.strokeId ?? '',
        checkpoints: parsed.checkpoints as ForehandCheckpoint[],
        overallConfidence: parsed.overallConfidence,
        notice: parsed.notice ?? '',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function TrainingCardPage() {
  const data = useMemo(() => loadSeedData(), []);
  const { sessions, comparison } = data;
  const baseline = sessions[0];
  const current = sessions[1];

  const ruleFocus = useMemo(
    () => selectNextTrainingFocus(baseline, current),
    [baseline, current]
  );

  const ruleTopFocuses = useMemo(
    () => selectTopTrainingFocuses(baseline, current, 3),
    [baseline, current]
  );

  // 从 SessionWorkspace 传递过来的分析上下文
  const analysisContext = useMemo(() => loadAnalysisContext(), []);

  // AI 生成的训练计划（优先显示）
  const [aiPlan, setAiPlan] = useState<TrainingPlanResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  // 当前显示的训练计划：AI 生成优先，否则规则
  const displayFocusTitle = aiPlan?.focusTitle ?? ruleFocus.title;
  const displayFocusInstruction = aiPlan?.focusInstruction ?? ruleFocus.instruction;
  const displayFocusReason = aiPlan?.focusReason ?? ruleFocus.reason;

  const displayTop3 = aiPlan?.top3 ?? ruleTopFocuses.map((f) => ({
    title: f.title,
    instruction: f.instruction,
    metricId: f.metricId,
  }));

  // 本地勾选状态（今日3件事完成情况）
  const [checked, setChecked] = useState<boolean[]>(() => ruleTopFocuses.map(() => false));
  const completedCount = checked.filter(Boolean).length;
  const [saved, setSaved] = useState(false);

  // AI 聊天状态
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const aiAvailable = isAIAvailable();

  // 当 displayTop3 长度变化时同步 checked
  useEffect(() => {
    setChecked((prev) => {
      const next = displayTop3.map((_, i) => prev[i] ?? false);
      return next;
    });
  }, [displayTop3.length]);

  const handleGeneratePlan = async () => {
    if (!analysisContext) return;
    setPlanLoading(true);
    setPlanError(null);
    try {
      const result = await generateTrainingPlan({ analysis: analysisContext });
      setAiPlan(result);
    } catch {
      setPlanError('训练计划生成失败，请稍后重试');
    } finally {
      setPlanLoading(false);
    }
  };

  // 构建训练计划上下文（供 AI 聊天使用）
  const trainingContext = useMemo(() => {
    const focusList = displayTop3
      .map((f, i) => `${i + 1}. ${f.title}\n   指令：${f.instruction}`)
      .join('\n');
    const evidenceList = comparison.evidence
      .map((ev) => `- ${ev.metricId}：${ev.explanation}`)
      .join('\n');
    return [
      `主训练重点：${displayFocusTitle}`,
      `训练指令：${displayFocusInstruction}`,
      `选择理由：${displayFocusReason}`,
      '',
      '今日 3 件事：',
      focusList,
      '',
      '当前证据：',
      evidenceList,
      '',
      '限制：仅适用于相同机位下的个人纵向比较，不输出球速、旋转、拍面角、真实触球时刻，不做伤病诊断。',
    ].join('\n');
  }, [displayFocusTitle, displayFocusInstruction, displayFocusReason, displayTop3, comparison]);

  // 自动滚动到最新消息
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const handleSendMessage = async () => {
    const question = chatInput.trim();
    if (!question || chatLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: question };
    const newMessages = [...chatMessages, userMsg];
    setChatMessages(newMessages);
    setChatInput('');
    setChatLoading(true);

    try {
      const response = await chatWithAI({
        question,
        context: trainingContext,
        history: chatMessages,
      });
      setChatMessages([...newMessages, { role: 'assistant', content: response.text }]);
    } catch {
      setChatMessages([...newMessages, { role: 'assistant', content: '抱歉，回复时出现错误，请稍后重试。' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleSaveFocus = () => {
    saveTrainingFocus({
      savedAt: new Date().toISOString(),
      sourceSessionId: current.id,
      title: displayFocusTitle,
      instruction: displayFocusInstruction,
      metricId: ruleFocus.metricId,
      reason: displayFocusReason,
      topFocuses: displayTop3.map((f, i) => ({
        title: f.title,
        instruction: f.instruction,
        metricId: f.metricId,
        reason: '',
        improved: i === 0,
        changePercent: 0,
      })),
    });
    setSaved(true);
  };

  return (
    <Layout>
      <div className="training">
        <h1 className="training-title">下一次训练卡</h1>

        {/* AI 聊天区 — 放在训练卡上方，作为主要交互入口 */}
        <section className="training-chat">
          <div className="training-chat-header">
            <h2 className="training-chat-title">AI 教练对话</h2>
            <span
              className={`brutal-tag small ${aiAvailable ? 'tag-stable' : 'tag-warn'}`}
            >
              {aiAvailable ? 'AI 模式' : '规则模式'}
            </span>
          </div>

          {/* AI 生成训练计划按钮 */}
          {analysisContext && (
            <div className="training-chat-generate">
              <button
                className="brutal-btn primary"
                onClick={handleGeneratePlan}
                disabled={planLoading}
              >
                {planLoading ? 'AI 教练生成中...' : (aiAvailable ? '生成训练计划' : '生成训练计划（规则模式）')}
              </button>
              {planError && (
                <div className="training-ai-error">{planError}</div>
              )}
              {aiPlan && (
                <div className="training-ai-source">
                  来源：{aiPlan.source === 'ai' ? 'DeepSeek AI' : '规则模板'}
                </div>
              )}
              {!aiPlan && !planLoading && (
                <p className="training-ai-hint">
                  点击按钮，{aiAvailable ? '由 AI 教练' : '由规则'}基于本次视频分析结果生成个性化训练计划，自动更新下方训练卡。
                </p>
              )}
            </div>
          )}

          <div className="training-chat-messages">
            {chatMessages.length === 0 && (
              <div className="training-chat-empty">
                {aiAvailable
                  ? '向 AI 教练提问任何关于训练的问题。试试："为什么选择这个训练重点？"或"回位时间怎么改善？"'
                  : 'AI 未配置，当前为规则模式。配置 DeepSeek API Key 后可获得更个性化回答。'}
              </div>
            )}
            {chatMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`training-chat-msg ${msg.role === 'user' ? 'user' : 'assistant'}`}
              >
                <span className="training-chat-msg-role">
                  {msg.role === 'user' ? '我' : '助理'}
                </span>
                <span className="training-chat-msg-content">{msg.content}</span>
              </div>
            ))}
            {chatLoading && (
              <div className="training-chat-msg assistant">
                <span className="training-chat-msg-role">助理</span>
                <span className="training-chat-msg-content training-chat-typing">
                  正在思考...
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="training-chat-input-area">
            <textarea
              className="training-chat-input"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="输入你的问题...（Enter 发送，Shift+Enter 换行）"
              rows={2}
              disabled={chatLoading}
            />
            <button
              className="brutal-btn primary small"
              onClick={handleSendMessage}
              disabled={!chatInput.trim() || chatLoading}
            >
              发送
            </button>
          </div>
        </section>

        {/* 训练卡 — 标记 (demo)，AI 生成后自动更新 */}
        <div className="training-card">
          <div className="training-card-badge">
            <span className="brutal-tag" style={{ background: 'var(--color-brand)', color: 'var(--color-brand-fg)' }}>
              {displayFocusTitle}
            </span>
            {!aiPlan && <span className="training-card-demo-tag">demo</span>}
          </div>

          <div className="training-card-instruction">
            {displayFocusInstruction}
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
            <p>{displayFocusReason}</p>
          </div>

          <div className="training-card-evidence">
            <h3>当前证据</h3>
            <div className="training-card-evidence-grid">
              {comparison.evidence.map((ev) => (
                <div key={ev.metricId} className="training-card-evidence-item">
                  <span className="brutal-tag" style={{
                    background: ev.status === 'STABLE_IMPROVEMENT' ? 'var(--status-success)' :
                      ev.status === 'POSSIBLE_IMPROVEMENT' ? 'var(--status-warning)' :
                      'var(--color-text-muted)',
                    color: 'var(--color-text-inverse)'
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
            <h3>限制说明</h3>
            <ul>
              <li>仅适用于相同机位下的个人纵向比较</li>
              <li>不输出球速、旋转、拍面角、真实触球时刻</li>
              <li>不做伤病诊断或职业相似度比较</li>
              <li>所有指标为基于二维视频的代理值</li>
            </ul>
          </div>
        </div>

        {/* 今日 3 件事聚焦强化 */}
        <section className="training-top3">
          <div className="training-top3-header">
            <h2 className="training-top3-title">今日 3 件事</h2>
            <span className="training-top3-progress">
              已完成 {completedCount}/{displayTop3.length}
            </span>
          </div>
          <p className="training-top3-hint">
            一次训练只聚焦以下 3 件事，完成一项勾选一项。新手切忌一次改太多。
          </p>
          <ol className="training-top3-list">
            {displayTop3.map((item, idx) => (
              <li
                key={`${item.metricId}-${idx}`}
                className={`training-top3-item ${checked[idx] ? 'checked' : ''} ${idx === 0 ? 'improved' : 'focus'}`}
              >
                <label className="training-top3-label">
                  <input
                    type="checkbox"
                    checked={checked[idx] ?? false}
                    onChange={(e) => {
                      setChecked((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)));
                    }}
                  />
                  <span className="training-top3-num">{idx + 1}</span>
                  <span className="training-top3-name">{item.title}</span>
                  <span className={`brutal-tag ${idx === 0 ? 'tag-stable' : 'tag-focus'}`}>
                    {idx === 0 ? '巩固' : '重点'}
                  </span>
                </label>
                <div className="training-top3-instruction">{item.instruction}</div>
              </li>
            ))}
          </ol>
        </section>

        <div className="training-actions">
          <Link to="/session/session-baseline" className="brutal-btn">
            ← 返回分析
          </Link>
          <button
            className={`brutal-btn ${saved ? '' : 'primary'}`}
            onClick={handleSaveFocus}
            disabled={saved}
          >
            {saved ? '已保存训练重点' : '保存训练重点'}
          </button>
          <Link to="/session/session-current" className="brutal-btn primary">
            去训练
          </Link>
        </div>
        {saved && (
          <div className="training-save-hint">
            训练重点已保存。下次上传视频时，系统将提示对照检查本次重点。
          </div>
        )}
      </div>
      <MobileActionBar>
        <button
          className={`brutal-btn ${saved ? '' : 'primary'}`}
          onClick={handleSaveFocus}
          disabled={saved}
        >
          {saved ? '已保存' : '保存重点'}
        </button>
        <Link to="/session/session-current" className="brutal-btn primary">
          去训练
        </Link>
      </MobileActionBar>
      <FloatingNav prevTo="/session/session-baseline" prevLabel="分析结果" nextTo="/timeline" nextLabel="训练时间线" />
    </Layout>
  );
}
