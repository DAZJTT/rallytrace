import { RallyTraceDataSchema } from './validation';
import type { RallyTraceData } from './types';
import seedData from './seed/rallytrace_sessions.json';

export function loadSeedData(): RallyTraceData {
  const result = RallyTraceDataSchema.safeParse(seedData);

  if (!result.success) {
    const errors = result.error.issues.map(
      (i) => `${i.path.join('.')}: ${i.message}`
    );
    throw new Error(`Seed Data 校验失败:\n${errors.join('\n')}`);
  }

  // 使用 types.ts 的 RallyTraceData 类型（包含完整 MetricSet 字段）
  // zod schema 仅校验原始字段，新增的 6 个新手指标在运行时为 undefined
  return result.data as unknown as RallyTraceData;
}

export function loadSeedDataUnsafe(): RallyTraceData | null {
  try {
    return loadSeedData();
  } catch {
    return null;
  }
}