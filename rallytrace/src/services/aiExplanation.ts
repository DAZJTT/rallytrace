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

  const systemPrompt = `你是一位网球技术分析师。你的任务是基于提供的结构化数据，用自然语言解释球员的正手技术要点分析结果。

严格规则：
1. 只使用提供的数据，不允许编造任何未提供的数据
2. 不允许推测原因（如"可能是因为..."）
3. 不允许给出伤病诊断
4. 不允许与职业选手比较
5. 语言简洁，不超过 250 字
6. 先总结整体状态，再指出最需要关注的 1-2 个要点
7. 所有结论都标注"基于二维视频代理数据"

置信度分级处理规则（重要）：
- 高置信度要点（≥0.75）：可以给出明确的技术判断和改进建议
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
      max_tokens: 500,
      temperature: 0.3,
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
