/**
 * AI 解释服务
 *
 * 当 AI_ENABLED 且 API Key 已配置时，调用 DeepSeek API 生成自然语言解释。
 * 否则回退到确定性规则模板。
 *
 * 设计原则：
 * - AI 只做"解释"，不做"判断"
 * - 输入严格结构化的指标数据，不允许 AI 编造数据
 * - prompt 约束 AI 只使用提供的数据，不允许推测原因
 * - 按置信度分级呈现：高/中/低三档，低置信度数据前置免责声明
 */

import { AI_CONFIG, isAIAvailable } from '../config/ai';
import type { ForehandAnalysisResult, ForehandCheckpoint } from '../data/types';
import { summarizeCheckpoints } from './forehandAnalysis';

export interface ExplanationRequest {
  strokeId: string;
  analysis: ForehandAnalysisResult;
  context?: string;
}

export interface ExplanationResponse {
  text: string;
  source: 'ai' | 'rule';
  /** 置信度分级 */
  confidenceTiers?: {
    high: string[];      // 高置信度要点名称
    medium: string[];    // 中置信度要点名称
    low: string[];       // 低置信度要点名称
  };
}

/** 置信度阈值 */
const CONFIDENCE_HIGH = 0.75;
const CONFIDENCE_MEDIUM = 0.6;

/**
 * 按置信度将 checkpoints 分为高/中/低三档
 */
function tierCheckpointsByConfidence(
  checkpoints: ForehandCheckpoint[]
): { high: ForehandCheckpoint[]; medium: ForehandCheckpoint[]; low: ForehandCheckpoint[] } {
  const high: ForehandCheckpoint[] = [];
  const medium: ForehandCheckpoint[] = [];
  const low: ForehandCheckpoint[] = [];

  for (const cp of checkpoints) {
    if (cp.confidence >= CONFIDENCE_HIGH) {
      high.push(cp);
    } else if (cp.confidence >= CONFIDENCE_MEDIUM) {
      medium.push(cp);
    } else {
      low.push(cp);
    }
  }

  return { high, medium, low };
}

/**
 * 生成正手技术要点解释
 */
export async function explainForehandAnalysis(
  request: ExplanationRequest
): Promise<ExplanationResponse> {
  const tiers = tierCheckpointsByConfidence(request.analysis.checkpoints);
  const confidenceTiers = {
    high: tiers.high.map((c) => c.name),
    medium: tiers.medium.map((c) => c.name),
    low: tiers.low.map((c) => c.name),
  };

  if (isAIAvailable()) {
    try {
      const text = await callDeepSeek(request, tiers);
      return { text, source: 'ai', confidenceTiers };
    } catch (e) {
      console.warn('AI 调用失败，回退到规则模板:', e);
    }
  }

  return {
    text: generateRuleBasedExplanation(request.analysis, tiers),
    source: 'rule',
    confidenceTiers,
  };
}

/**
 * 调用 DeepSeek API
 */
async function callDeepSeek(
  request: ExplanationRequest,
  tiers: { high: ForehandCheckpoint[]; medium: ForehandCheckpoint[]; low: ForehandCheckpoint[] }
): Promise<string> {
  const { analysis } = request;
  const summary = summarizeCheckpoints(analysis.checkpoints);

  // 按置信度分组输出数据，让 AI 区分对待
  const formatGroup = (label: string, items: ForehandCheckpoint[]) => {
    if (items.length === 0) return `${label}: 无`;
    const data = items
      .map((cp) => ({
        要点: cp.name,
        阶段: cp.category,
        代理值: cp.value,
        参考范围: `${cp.referenceRange.min}-${cp.referenceRange.max}${cp.unit}`,
        状态: cp.status,
        置信度: cp.confidence.toFixed(2),
      }));
    return `${label}:\n${JSON.stringify(data, null, 2)}`;
  };

  const systemPrompt = `你是一位经验丰富的网球教练，擅长基于视频分析向球员讲解正手技术。你的任务是像一个真实教练在场边跟球员复盘那样，系统化地解读本次正手击球的技术要点分析结果。

教练视角的解读结构（按此顺序输出）：

1. 【整体评价】（1-2 句）
   用教练的口吻概括这次击球的整体表现。例如"这次正手整体发力链条比较顺畅，但击球点偏后"。
   基于良好/注意/待改进的统计数字，给出定性判断。

2. 【核心问题】（1-2 个，每个 2-3 句）
   从"待改进"和"注意"状态的高置信度要点中，挑出最影响击球质量的 1-2 个问题。
   每个问题要说清楚：
   - 具体问题是什么（用球员能听懂的话，不要用"代理值"这种技术术语）
   - 这个问题会导致什么后果（对击球效果的实际影响）
   - 教练建议怎么改（具体、可执行的动作指令，比如"引拍时让左手指向右侧围栏"而不是"增加肩髋分离"）

3. 【做得好的地方】（1 句）
   从"良好"状态的高置信度要点中，肯定 1 个做得好的动作，让球员知道继续保持什么。

4. 【训练建议】（1-2 句）
   基于以上分析，给出下次训练的具体方向。比如"下次训练重点感受击球点在身体前方的位置"。

严格规则：
1. 只使用提供的数据，不允许编造任何未提供的数据
2. 不允许给出伤病诊断
3. 不允许与职业选手比较
4. 语言要像教练说话，直接、具体、可执行，不要学术化
5. 不超过 400 字
6. 所有结论都标注"基于二维视频代理数据"
7. 不要逐条罗列所有要点，只讲最重要的

置信度分级处理规则：
- 高置信度要点（≥0.75）：可以给出明确的技术判断和具体改进建议
- 中置信度要点（0.6-0.74）：用"初步观察"等弱化措辞，建议复测确认
- 低置信度要点（<0.6）：不要基于这些数据下结论，只提示"该要点数据置信度较低，建议在标准拍摄条件下复测"
- 若整体置信度低于 0.6，开头必须加上免责声明："本次分析数据置信度较低，以下解读仅供参考。"`;

  const userPrompt = `请解释以下正手技术分析结果：

整体统计：良好 ${summary.good}，注意 ${summary.attention}，待改进 ${summary.needsWork}，数据不足 ${summary.insufficient}
整体置信度：${analysis.overallConfidence.toFixed(2)}

${formatGroup('高置信度要点', tiers.high)}

${formatGroup('中置信度要点', tiers.medium)}

${formatGroup('低置信度要点', tiers.low)}`;

  const response = await fetch(`${AI_CONFIG.DEEPSEEK_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_CONFIG.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: AI_CONFIG.DEEPSEEK_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 800,
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(AI_CONFIG.REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content ?? '';
}

/**
 * 确定性规则模板（AI 不可用时回退）
 */
function generateRuleBasedExplanation(
  analysis: ForehandAnalysisResult,
  tiers: { high: ForehandCheckpoint[]; medium: ForehandCheckpoint[]; low: ForehandCheckpoint[] }
): string {
  const summary = summarizeCheckpoints(analysis.checkpoints);
  const parts: string[] = [];

  // 低置信度前置免责声明
  if (analysis.overallConfidence < CONFIDENCE_MEDIUM) {
    parts.push('⚠️ 本次分析数据置信度较低，以下解读仅供参考，建议在标准拍摄条件下复测。');
  }

  // 整体状态
  parts.push(
    `本次分析共 ${analysis.checkpoints.length} 项要点：良好 ${summary.good} 项，注意 ${summary.attention} 项，待改进 ${summary.needsWork} 项，数据不足 ${summary.insufficient} 项。`
  );

  // 优先基于高置信度数据给出改进建议
  const highNeedsWork = tiers.high.filter((c) => c.status === 'NEEDS_WORK');
  const highAttention = tiers.high.filter((c) => c.status === 'ATTENTION');
  const mediumNeedsWork = tiers.medium.filter((c) => c.status === 'NEEDS_WORK');

  if (highNeedsWork.length > 0) {
    const names = highNeedsWork.slice(0, 2).map((c) => c.name).join('、');
    parts.push(`最需要关注的是 ${names}。`);
    if (highNeedsWork[0]) {
      parts.push(highNeedsWork[0].coachingTip);
    }
  } else if (highAttention.length > 0) {
    const names = highAttention.slice(0, 2).map((c) => c.name).join('、');
    parts.push(`建议关注 ${names} 的稳定性。`);
  } else if (mediumNeedsWork.length > 0) {
    const names = mediumNeedsWork.slice(0, 2).map((c) => c.name).join('、');
    parts.push(`初步观察到 ${names} 可能需要改进，建议复测确认。`);
  } else if (summary.good >= 8) {
    parts.push('整体技术要点表现良好，保持当前训练节奏。');
  }

  // 低置信度数据只提示重新拍摄
  if (tiers.low.length > 0) {
    const lowNames = tiers.low.slice(0, 3).map((c) => c.name).join('、');
    parts.push(`以下要点数据置信度较低（${lowNames}），不建议据此下结论，建议重新拍摄。`);
  }

  parts.push('以上基于二维视频代理数据，仅用于个人纵向比较。');

  return parts.join('');
}

/* ==========================================================================
   AI 训练计划生成 — 基于技术分析结果生成个性化训练计划
   ========================================================================== */

export interface TrainingPlanRequest {
  analysis: ForehandAnalysisResult;
}

export interface TrainingPlanItem {
  title: string;
  instruction: string;
  metricId: string;
}

export interface TrainingPlanResponse {
  focusTitle: string;
  focusInstruction: string;
  focusReason: string;
  top3: TrainingPlanItem[];
  source: 'ai' | 'rule';
}

/**
 * 生成训练计划
 *
 * 基于技术分析结果，由 AI 教练生成个性化训练计划。
 * AI 不可用时回退到规则模板。
 */
export async function generateTrainingPlan(
  request: TrainingPlanRequest
): Promise<TrainingPlanResponse> {
  const tiers = tierCheckpointsByConfidence(request.analysis.checkpoints);

  if (isAIAvailable()) {
    try {
      return await callDeepSeekTrainingPlan(request, tiers);
    } catch (e) {
      console.warn('AI 训练计划生成失败，回退到规则模板:', e);
    }
  }

  return generateRuleBasedTrainingPlan(request, tiers);
}

/**
 * 调用 DeepSeek API 生成训练计划
 */
async function callDeepSeekTrainingPlan(
  request: TrainingPlanRequest,
  tiers: { high: ForehandCheckpoint[]; medium: ForehandCheckpoint[]; low: ForehandCheckpoint[] }
): Promise<TrainingPlanResponse> {
  const { analysis } = request;
  const summary = summarizeCheckpoints(analysis.checkpoints);

  const formatGroup = (label: string, items: ForehandCheckpoint[]) => {
    if (items.length === 0) return `${label}: 无`;
    const data = items.map((cp) => ({
      要点: cp.name,
      阶段: cp.category,
      代理值: cp.value,
      参考范围: `${cp.referenceRange.min}-${cp.referenceRange.max}${cp.unit}`,
      状态: cp.status,
      置信度: cp.confidence.toFixed(2),
      教练提示: cp.coachingTip,
    }));
    return `${label}:\n${JSON.stringify(data, null, 2)}`;
  };

  const systemPrompt = `你是一位经验丰富的网球教练，正在为球员制定下一次的训练计划。基于视频分析的技术要点结果，生成一份具体、可执行的训练计划。

输出格式（严格按 JSON 输出，不要有任何额外文字）：
{
  "focusTitle": "训练重点标题（10字以内，如'击球点前移'）",
  "focusInstruction": "训练指令（1-2句，具体可执行，如'引拍时让左手指向右侧围栏，感受击球点在身体前方的位置'）",
  "focusReason": "选择理由（1-2句，说明为什么选这个重点）",
  "top3": [
    {
      "title": "训练任务1标题（8字以内）",
      "instruction": "具体执行方式（1-2句，球员能直接照做）",
      "metricId": "对应的指标ID（如 kneeLoadAngleDeg）"
    },
    {
      "title": "训练任务2标题",
      "instruction": "具体执行方式",
      "metricId": "对应指标ID"
    },
    {
      "title": "训练任务3标题",
      "instruction": "具体执行方式",
      "metricId": "对应指标ID"
    }
  ]
}

制定原则：
1. 训练重点从"待改进"状态的高置信度要点中选取最影响击球质量的1个
2. 今日3件事围绕训练重点展开，包含1个巩固项（做得好的）和2个改进项
3. 每个任务的指令必须具体、可执行，用球员能听懂的语言（不要用"代理值"等术语）
4. 如果没有高置信度的"待改进"项，从"注意"状态中选取
5. 如果整体置信度低于0.6，训练重点选"标准拍摄条件复测"
6. 不允许给出伤病诊断
7. 所有判断基于二维视频代理数据`;

  const userPrompt = `请基于以下正手技术分析结果制定训练计划：

整体统计：良好 ${summary.good}，注意 ${summary.attention}，待改进 ${summary.needsWork}，数据不足 ${summary.insufficient}
整体置信度：${analysis.overallConfidence.toFixed(2)}

${formatGroup('高置信度要点', tiers.high)}

${formatGroup('中置信度要点', tiers.medium)}

${formatGroup('低置信度要点', tiers.low)}`;

  const response = await fetch(`${AI_CONFIG.DEEPSEEK_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_CONFIG.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: AI_CONFIG.DEEPSEEK_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 1000,
      temperature: 0.5,
    }),
    signal: AbortSignal.timeout(AI_CONFIG.REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status}`);
  }

  const data = await response.json();
  const content = data.choices[0]?.message?.content ?? '';

  // 解析 JSON（兼容 AI 可能返回 markdown 代码块）
  const jsonStr = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const parsed = JSON.parse(jsonStr);

  return {
    focusTitle: parsed.focusTitle ?? '技术巩固',
    focusInstruction: parsed.focusInstruction ?? '',
    focusReason: parsed.focusReason ?? '',
    top3: Array.isArray(parsed.top3) ? parsed.top3.map((item: { title?: string; instruction?: string; metricId?: string }, idx: number) => ({
      title: item.title ?? `训练任务${idx + 1}`,
      instruction: item.instruction ?? '',
      metricId: item.metricId ?? '',
    })) : [],
    source: 'ai',
  };
}

/**
 * 规则模板生成训练计划（AI 不可用时回退）
 */
function generateRuleBasedTrainingPlan(
  request: TrainingPlanRequest,
  tiers: { high: ForehandCheckpoint[]; medium: ForehandCheckpoint[]; low: ForehandCheckpoint[] }
): TrainingPlanResponse {
  const { analysis } = request;

  // 优先从高置信度的"待改进"中选取训练重点
  const highNeedsWork = tiers.high.filter((c) => c.status === 'NEEDS_WORK');
  const highAttention = tiers.high.filter((c) => c.status === 'ATTENTION');
  const highGood = tiers.high.filter((c) => c.status === 'GOOD');
  const mediumNeedsWork = tiers.medium.filter((c) => c.status === 'NEEDS_WORK');

  let focus: ForehandCheckpoint;
  let focusReason: string;

  if (analysis.overallConfidence < 0.6) {
    return {
      focusTitle: '标准拍摄复测',
      focusInstruction: '当前分析数据置信度较低，建议在标准拍摄条件下（侧拍、固定机位、全身入镜）重新录制并复测，以获得可靠的技术分析。',
      focusReason: '本次分析整体置信度偏低，现有数据不足以支撑可靠的训练计划制定。',
      top3: [
        { title: '侧拍机位', instruction: '确保拍摄角度为正侧面，球员全身入镜，相机固定不动。', metricId: '' },
        { title: '充足光线', instruction: '在光线充足的环境下拍摄，避免逆光或阴影。', metricId: '' },
        { title: '多次击球', instruction: '录制至少 5 次完整正手击球，确保有足够的有效样本。', metricId: '' },
      ],
      source: 'rule',
    };
  }

  if (highNeedsWork.length > 0) {
    focus = highNeedsWork[0];
    focusReason = `${focus.name}处于"待改进"状态（代理值 ${focus.value}${focus.unit}，参考范围 ${focus.referenceRange.min}-${focus.referenceRange.max}${focus.unit}），是当前最需要优先改善的技术环节。`;
  } else if (highAttention.length > 0) {
    focus = highAttention[0];
    focusReason = `${focus.name}处于"注意"状态，需要关注其稳定性。`;
  } else if (mediumNeedsWork.length > 0) {
    focus = mediumNeedsWork[0];
    focusReason = `初步观察到 ${focus.name} 可能需要改进，建议复测确认。`;
  } else {
    focus = highGood[0] ?? analysis.checkpoints[0];
    focusReason = '整体技术表现良好，建议保持当前训练节奏并巩固优势环节。';
  }

  // 构建 top3：1个巩固项 + 2个改进项
  const top3: TrainingPlanItem[] = [];

  // 巩固项
  if (highGood.length > 0) {
    const good = highGood[0];
    top3.push({
      title: good.name,
      instruction: good.coachingTip,
      metricId: good.id,
    });
  }

  // 改进项
  const improveItems = [...highNeedsWork, ...highAttention];
  for (const cp of improveItems.slice(0, 2)) {
    top3.push({
      title: cp.name,
      instruction: cp.coachingTip,
      metricId: cp.id,
    });
  }

  // 不足3个则用中置信度补充
  while (top3.length < 3 && mediumNeedsWork.length > 0) {
    const cp = mediumNeedsWork[top3.length - 1] ?? mediumNeedsWork[0];
    top3.push({
      title: cp.name,
      instruction: cp.coachingTip,
      metricId: cp.id,
    });
  }

  // 仍不足3个则用任意checkpoint补充
  while (top3.length < 3 && analysis.checkpoints.length > top3.length) {
    const cp = analysis.checkpoints[top3.length];
    top3.push({
      title: cp.name,
      instruction: cp.coachingTip,
      metricId: cp.id,
    });
  }

  return {
    focusTitle: focus.name,
    focusInstruction: focus.coachingTip,
    focusReason,
    top3: top3.slice(0, 3),
    source: 'rule',
  };
}

/* ==========================================================================
   AI 聊天服务 — 训练计划追问
   ========================================================================== */

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  /** 用户当前问题 */
  question: string;
  /** 训练计划上下文（结构化文本） */
  context: string;
  /** 历史对话（可选） */
  history?: ChatMessage[];
}

export interface ChatResponse {
  text: string;
  source: 'ai' | 'rule';
}

/**
 * 训练计划追问聊天
 *
 * 当 AI 可用时调用 DeepSeek，否则回退到规则模板。
 */
export async function chatWithAI(request: ChatRequest): Promise<ChatResponse> {
  if (isAIAvailable()) {
    try {
      const text = await callDeepSeekChat(request);
      return { text, source: 'ai' };
    } catch (e) {
      console.warn('AI 聊天调用失败，回退到规则模板:', e);
    }
  }
  return {
    text: generateRuleBasedChatResponse(request),
    source: 'rule',
  };
}

/**
 * 调用 DeepSeek API 进行多轮对话
 */
async function callDeepSeekChat(request: ChatRequest): Promise<string> {
  const systemPrompt = `你是一位网球训练助理。用户正在查看自己的训练计划，并基于以下训练上下文向你提问。

训练计划上下文：
${request.context}

严格规则：
1. 只基于提供的训练计划上下文回答，不允许编造任何未提供的数据
2. 不允许给出伤病诊断
3. 不允许与职业选手比较
4. 语言简洁，不超过 300 字
5. 所有结论都标注"基于二维视频代理数据"
6. 如果用户的问题超出训练计划上下文范围，坦诚告知并引导回训练计划相关话题`;

  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];

  // 加入历史对话
  if (request.history && request.history.length > 0) {
    for (const msg of request.history) {
      messages.push({ role: msg.role, content: msg.content });
    }
  }

  // 当前用户问题
  messages.push({ role: 'user', content: request.question });

  const response = await fetch(`${AI_CONFIG.DEEPSEEK_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_CONFIG.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: AI_CONFIG.DEEPSEEK_MODEL,
      messages,
      max_tokens: 600,
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(AI_CONFIG.REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content ?? '';
}

/**
 * 规则模板聊天回复（AI 不可用时回退）
 *
 * 基于关键词做简单匹配，提供有用的引导。
 */
function generateRuleBasedChatResponse(request: ChatRequest): string {
  const q = request.question.toLowerCase();

  if (q.includes('机位') || q.includes('拍摄') || q.includes('角度')) {
    return '关于拍摄机位：请保持后侧约 45° 固定机位，确保全身入镜，每次复测尽量保持同一位置和条件。一致的机位是纵向比较有效的前提。以上基于二维视频代理数据。';
  }

  if (q.includes('回位') || q.includes('recovery')) {
    return '回位时间反映击球后回到准备姿势的速度。数值越低越好。建议通过分腿垫步和击球后立即复位来改善。下次保持同一机位复测即可对比。以上基于二维视频代理数据。';
  }

  if (q.includes('随挥') || q.includes('follow')) {
    return '随挥完整度反映击球后挥拍是否充分完成。数值越高越好。建议关注击球后球拍是否完整绕过身体，以及非持拍手的平衡配合。以上基于二维视频代理数据。';
  }

  if (q.includes('膝') || q.includes('knee')) {
    return '膝部加载角度反映蓄力阶段膝盖的弯曲程度。适度弯曲有助于发力。建议关注加载阶段重心的下沉和膝盖的弯曲幅度。以上基于二维视频代理数据。';
  }

  if (q.includes('肩髋') || q.includes('分离') || q.includes('separation')) {
    return '肩髋分离代理反映躯干旋转的蓄力效果。适度分离有助于力量传递。建议关注引拍时肩部转动大于髋部的幅度差。以上基于二维视频代理数据。';
  }

  if (q.includes('样本') || q.includes('几次') || q.includes('多少')) {
    return '建议每次训练采集至少 10 次正手击球作为样本。样本越多，中位数和分布越稳定，对比结论越可靠。以上基于二维视频代理数据。';
  }

  if (q.includes('频率') || q.includes('多久') || q.includes('什么时候')) {
    return '建议每 1-2 周进行一次复测训练，保持相同机位和条件。间隔太短变化不明显，间隔太长难以归因。一次训练只聚焦 3 件事，避免一次改太多。以上基于二维视频代理数据。';
  }

  // 默认回复
  return 'AI 当前未配置，处于规则模式。你可以询问关于拍摄机位、回位时间、随挥完整度、膝部加载、肩髋分离、样本数量或训练频率等问题。配置 DeepSeek API Key 后可获得更个性化的回答。以上基于二维视频代理数据。';
}
