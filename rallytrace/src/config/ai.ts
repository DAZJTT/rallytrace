/**
 * RallyTrace AI 配置
 *
 * 配置方式：编辑项目根目录的 .env 文件
 *
 *   VITE_DEEPSEEK_API_KEY=sk-xxxxxxxxxxxx
 *   VITE_AI_ENABLED=true
 *
 * 获取 API Key: https://platform.deepseek.com/
 */

export const AI_CONFIG = {
  DEEPSEEK_API_KEY: import.meta.env.VITE_DEEPSEEK_API_KEY ?? '',
  DEEPSEEK_MODEL: import.meta.env.VITE_DEEPSEEK_MODEL ?? 'deepseek-chat',
  DEEPSEEK_BASE_URL: import.meta.env.VITE_DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com/v1',
  AI_ENABLED: import.meta.env.VITE_AI_ENABLED === 'true',
  REQUEST_TIMEOUT_MS: 15000,
} as const;

/**
 * 检查 AI 是否可用
 */
export function isAIAvailable(): boolean {
  return AI_CONFIG.AI_ENABLED && AI_CONFIG.DEEPSEEK_API_KEY.length > 0;
}

/**
 * 获取 API Key（仅用于运行时调用）
 */
export function getAPIKey(): string {
  return AI_CONFIG.DEEPSEEK_API_KEY;
}
