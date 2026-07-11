/**
 * 端到端集成测试：验证完整数据流
 *
 * 数据流：Seed JSON → Zod Validate → loader → metrics → forehandAnalysis → comparison
 */
import { describe, it, expect } from 'vitest';
import { loadSeedData, loadSeedDataUnsafe } from '../data/loader';
import { summarizeSessionMetrics, getValidStrokes } from '../services/metrics';
import { compareSessionMetrics } from '../services/comparison';
import { selectNextTrainingFocus } from '../services/training';
import { analyzeForehand, summarizeCheckpoints, compareCheckpoints } from '../services/forehandAnalysis';
import type { PoseFrame } from '../data/types';
import poseTemplate from '../data/seed/pose_replay_template.json';

const poseFrames = poseTemplate.frames as unknown as PoseFrame[];

describe('端到端集成测试：完整数据流', () => {
  describe('1. Seed Data 加载与校验', () => {
    it('loadSeedData 应成功加载并通过 Zod 校验', () => {
      const data = loadSeedData();
      expect(data).toBeDefined();
      expect(data.player.id).toBe('demo-player-01');
      expect(data.player.handedness).toBe('RIGHT');
      expect(data.sessions).toHaveLength(2);
      expect(data.comparison).toBeDefined();
    });

    it('loadSeedDataUnsafe 应返回有效数据（非 null）', () => {
      const data = loadSeedDataUnsafe();
      expect(data).not.toBeNull();
      expect(data?.sessions).toHaveLength(2);
    });

    it('两个 session 各有预期的 strokes 数量（基线 8，复测 10）', () => {
      const data = loadSeedData();
      expect(data.sessions[0].strokes).toHaveLength(8);
      expect(data.sessions[1].strokes).toHaveLength(10);
    });

    it('session IDs 符合预期', () => {
      const data = loadSeedData();
      expect(data.sessions[0].id).toBe('session-baseline');
      expect(data.sessions[1].id).toBe('session-current');
    });
  });

  describe('2. 指标统计服务', () => {
    it('每个 session 能计算指标汇总', () => {
      const data = loadSeedData();
      const expectedCounts = [8, 10];
      data.sessions.forEach((session, i) => {
        const summary = summarizeSessionMetrics(session.strokes);
        expect(summary.recoveryDurationMs.sampleCount).toBe(expectedCounts[i]);
        expect(summary.followThroughCompleteness.sampleCount).toBe(expectedCounts[i]);
        expect(summary.kneeLoadAngleDeg.sampleCount).toBe(expectedCounts[i]);
        expect(summary.separationProxyDeg.sampleCount).toBe(expectedCounts[i]);
        // 中位数应该是有效数字
        expect(summary.recoveryDurationMs.median).toBeGreaterThan(0);
        expect(summary.followThroughCompleteness.median).toBeGreaterThan(0);
      });
    });

    it('getValidStrokes 能正确过滤有效击球', () => {
      const data = loadSeedData();
      const expectedCounts = [8, 10];
      data.sessions.forEach((session, i) => {
        const valid = getValidStrokes(session.strokes);
        expect(valid).toHaveLength(expectedCounts[i]);
      });
    });
  });

  describe('3. 正手 16 要点分析', () => {
    it('每个 stroke 的分析应产生 16 个 checkpoints', () => {
      const data = loadSeedData();
      for (const session of data.sessions) {
        for (const stroke of session.strokes) {
          const result = analyzeForehand(stroke.id, stroke.metrics, poseFrames);
          expect(result.checkpoints).toHaveLength(16);
          expect(result.strokeId).toBe(stroke.id);
          expect(result.overallConfidence).toBeGreaterThan(0);
          expect(result.notice).toContain('二维视频');
        }
      }
    });

    it('16 个 checkpoint IDs 应覆盖所有技术要点', () => {
      const data = loadSeedData();
      const stroke = data.sessions[0].strokes[0];
      const result = analyzeForehand(stroke.id, stroke.metrics, poseFrames);
      const expectedIds = [
        'hipRotation',
        'elbowLead',
        'weightTransfer',
        'wristLayback',
        'trunkRotation',
        'armNotPinned',
        'shoulderNotOpen',
        'contactPoint',
        'racketHeadLag',
        'racketHeadDrop',
        'splitStep',
        'headStability',
        'nonDominantHandSync',
        'kneeExtension',
        'stanceWidth',
        'followThroughFinish',
      ];
      const actualIds = result.checkpoints.map((c) => c.id);
      expect(actualIds).toEqual(expectedIds);
    });

    it('每个 checkpoint 应有完整的字段', () => {
      const data = loadSeedData();
      const stroke = data.sessions[0].strokes[0];
      const result = analyzeForehand(stroke.id, stroke.metrics, poseFrames);
      for (const cp of result.checkpoints) {
        expect(cp.id).toBeTruthy();
        expect(cp.name).toBeTruthy();
        expect(cp.category).toBeTruthy();
        expect(cp.proxyLabel).toBeTruthy();
        expect(cp.referenceRange).toBeDefined();
        expect(cp.referenceRange.min).toBeLessThanOrEqual(cp.referenceRange.max);
        expect(cp.status).toMatch(/GOOD|ATTENTION|NEEDS_WORK|INSUFFICIENT_DATA/);
        expect(cp.confidence).toBeGreaterThanOrEqual(0);
        expect(cp.confidence).toBeLessThanOrEqual(1);
        expect(cp.limitation).toBeTruthy();
        expect(cp.coachingTip).toBeTruthy();
      }
    });

    it('summarizeCheckpoints 应正确统计各状态数量', () => {
      const data = loadSeedData();
      const stroke = data.sessions[0].strokes[0];
      const result = analyzeForehand(stroke.id, stroke.metrics, poseFrames);
      const summary = summarizeCheckpoints(result.checkpoints);
      const total = summary.good + summary.attention + summary.needsWork + summary.insufficient;
      expect(total).toBe(16);
    });
  });

  describe('4. 两次训练对比', () => {
    it('compareSessionMetrics 应生成 4 项指标对比', () => {
      const data = loadSeedData();
      const comparisons = compareSessionMetrics(data.sessions[0], data.sessions[1]);
      expect(comparisons).toHaveLength(4);
      for (const comp of comparisons) {
        expect(comp.metricId).toBeTruthy();
        expect(comp.label).toBeTruthy();
        expect(comp.baseline).toBeDefined();
        expect(comp.current).toBeDefined();
        expect(comp.direction).toMatch(/improved|regressed|stable/);
      }
    });

    it('复测 session 的随挥完整度应优于基线（改善方向）', () => {
      const data = loadSeedData();
      const comparisons = compareSessionMetrics(data.sessions[0], data.sessions[1]);
      const followThrough = comparisons.find((c) => c.metricId === 'followThroughCompleteness');
      expect(followThrough).toBeDefined();
      // 基线中位数 0.71，复测中位数应该更高（改善）
      expect(followThrough!.current.median).toBeGreaterThan(followThrough!.baseline.median);
    });

    it('复测 session 的回位时间应短于基线（改善方向）', () => {
      const data = loadSeedData();
      const comparisons = compareSessionMetrics(data.sessions[0], data.sessions[1]);
      const recovery = comparisons.find((c) => c.metricId === 'recoveryDurationMs');
      expect(recovery).toBeDefined();
      // 回位时间越短越好，复测应该更短
      expect(recovery!.current.median).toBeLessThan(recovery!.baseline.median);
    });
  });

  describe('5. 正手要点对比', () => {
    it('compareCheckpoints 应生成 16 项要点对比', () => {
      const data = loadSeedData();
      const baselineStroke = data.sessions[0].strokes[0];
      const currentStroke = data.sessions[1].strokes[0];
      const baselineAnalysis = analyzeForehand(baselineStroke.id, baselineStroke.metrics, poseFrames);
      const currentAnalysis = analyzeForehand(currentStroke.id, currentStroke.metrics, poseFrames);
      const comparison = compareCheckpoints(baselineAnalysis, currentAnalysis);

      expect(comparison).toHaveLength(16);
      for (const cp of comparison) {
        expect(cp.checkpointId).toBeTruthy();
        expect(cp.name).toBeTruthy();
        expect(cp.baselineStatus).toMatch(/GOOD|ATTENTION|NEEDS_WORK|INSUFFICIENT_DATA/);
        expect(cp.currentStatus).toMatch(/GOOD|ATTENTION|NEEDS_WORK|INSUFFICIENT_DATA/);
        expect(typeof cp.improved).toBe('boolean');
      }
    });
  });

  describe('6. 训练重点生成', () => {
    it('selectNextTrainingFocus 应返回有效的训练重点', () => {
      const data = loadSeedData();
      const focus = selectNextTrainingFocus(data.sessions[0], data.sessions[1]);
      expect(focus).toBeDefined();
      expect(focus.title).toBeTruthy();
      expect(focus.instruction).toBeTruthy();
      expect(focus.metricId).toBeTruthy();
    });
  });

  describe('7. 证据数据完整性', () => {
    it('comparison.evidence 应包含至少 3 组证据', () => {
      const data = loadSeedData();
      expect(data.comparison.evidence.length).toBeGreaterThanOrEqual(3);
      for (const ev of data.comparison.evidence) {
        expect(ev.metricId).toBeTruthy();
        expect(ev.explanation).toBeTruthy();
        expect(ev.caveat).toBeTruthy();
        expect(ev.baseline.sampleCount).toBeGreaterThan(0);
        expect(ev.current.sampleCount).toBeGreaterThan(0);
      }
    });
  });
});
