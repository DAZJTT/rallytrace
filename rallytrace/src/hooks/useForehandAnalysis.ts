import { useMemo } from 'react';
import type { StrokeRep, PoseFrame, ForehandAnalysisResult } from '../data/types';
import { analyzeForehand } from '../services/forehandAnalysis';
import poseTemplate from '../data/seed/pose_replay_template.json';

/**
 * 对选中的击球执行正手技术要点分析
 *
 * 使用 Seed Data 中的 pose_replay_template.json 作为示意姿态数据，
 * 结合击球的 MetricSet 计算 16 个技术要点的代理值。
 * 若传入 externalFrames，则使用真实提取的帧数据替代模板。
 */
export function useForehandAnalysis(
  stroke: StrokeRep | null,
  externalFrames?: PoseFrame[]
): ForehandAnalysisResult | null {
  return useMemo(() => {
    if (!stroke) return null;

    const poseFrames = externalFrames ?? (poseTemplate.frames as unknown as PoseFrame[]);
    return analyzeForehand(stroke.id, stroke.metrics, poseFrames);
  }, [stroke, externalFrames]);
}