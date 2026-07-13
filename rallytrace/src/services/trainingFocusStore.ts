/**
 * 训练重点本地存储服务
 *
 * 将训练卡保存到 localStorage，形成"定目标 → 练 → 复测 → 看效果"闭环。
 *
 * 存储结构：
 * - rallytrace:training-focus — 上次保存的训练重点
 * - rallytrace:training-history — 历史训练记录（含重点和完成情况）
 */

const FOCUS_KEY = 'rallytrace:training-focus';
const HISTORY_KEY = 'rallytrace:training-history';

/** 保存的训练重点 */
export interface SavedTrainingFocus {
  /** 保存时间戳 */
  savedAt: string;
  /** 来源 session ID */
  sourceSessionId: string;
  /** 主重点标题 */
  title: string;
  /** 训练指令 */
  instruction: string;
  /** 关联指标 ID */
  metricId: string;
  /** 选择理由 */
  reason: string;
  /** 3 件事清单 */
  topFocuses: Array<{
    title: string;
    instruction: string;
    metricId: string;
    reason: string;
    improved: boolean;
    changePercent: number;
  }>;
  /** 目标值（如有） */
  targetValue?: number;
  /** 目标单位 */
  targetUnit?: string;
}

/** 历史训练记录 */
export interface TrainingHistoryEntry {
  /** 训练日期 */
  date: string;
  /** Session ID */
  sessionId: string;
  /** 关联的训练重点 */
  focus?: SavedTrainingFocus;
  /** 是否已完成对照检查 */
  reviewed: boolean;
}

/**
 * 保存训练重点到 localStorage
 */
export function saveTrainingFocus(focus: SavedTrainingFocus): void {
  try {
    localStorage.setItem(FOCUS_KEY, JSON.stringify(focus));
  } catch (e) {
    console.warn('保存训练重点失败:', e);
  }
}

/**
 * 读取上次保存的训练重点
 */
export function loadTrainingFocus(): SavedTrainingFocus | null {
  try {
    const raw = localStorage.getItem(FOCUS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedTrainingFocus;
  } catch (e) {
    console.warn('读取训练重点失败:', e);
    return null;
  }
}

/**
 * 清除训练重点（对照检查完成后）
 */
export function clearTrainingFocus(): void {
  try {
    localStorage.removeItem(FOCUS_KEY);
  } catch (e) {
    console.warn('清除训练重点失败:', e);
  }
}

/**
 * 保存历史训练记录
 */
export function saveTrainingHistory(entry: TrainingHistoryEntry): void {
  try {
    const history = loadTrainingHistory();
    // 去重：同一天只保留最新
    const filtered = history.filter((h) => h.date !== entry.date);
    filtered.push(entry);
    filtered.sort((a, b) => a.date.localeCompare(b.date));
    // 只保留最近 50 条
    const trimmed = filtered.slice(-50);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.warn('保存训练历史失败:', e);
  }
}

/**
 * 读取历史训练记录
 */
export function loadTrainingHistory(): TrainingHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TrainingHistoryEntry[];
  } catch (e) {
    console.warn('读取训练历史失败:', e);
    return [];
  }
}

/**
 * 检查是否有上次训练重点待对照
 */
export function hasPendingFocus(): boolean {
  return loadTrainingFocus() !== null;
}
