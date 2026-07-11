import { useState, useCallback, useMemo } from 'react';
import type { PoseFrame, PoseReplayData } from '../data/types';
import poseTemplate from '../data/seed/pose_replay_template.json';

export function usePoseReplay(externalFrames?: PoseFrame[]) {
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const data = poseTemplate as unknown as PoseReplayData;
  const frames: PoseFrame[] = externalFrames ?? data.frames;
  const totalFrames = frames.length;

  const currentFrame = frames[currentFrameIndex] ?? null;
  const peakFrameIndex = frames.findIndex((f) => f.stage === 'PEAK_PROXY');

  const progress = totalFrames > 1 ? currentFrameIndex / (totalFrames - 1) : 0;

  const stageLabel = useMemo(() => {
    const labels: Record<string, string> = {
      READY: '准备',
      LOAD: '加载',
      FORWARD_SWING: '向前挥拍',
      PEAK_PROXY: '动作峰值代理点',
      FOLLOW_THROUGH: '随挥',
      RECOVERY: '回位',
    };
    return currentFrame ? labels[currentFrame.stage] ?? currentFrame.stage : '';
  }, [currentFrame]);

  const setFrameByProgress = useCallback((p: number) => {
    const idx = Math.round(p * (totalFrames - 1));
    setCurrentFrameIndex(Math.max(0, Math.min(totalFrames - 1, idx)));
  }, [totalFrames]);

  const goToFrame = useCallback((idx: number) => {
    setCurrentFrameIndex(Math.max(0, Math.min(totalFrames - 1, idx)));
  }, [totalFrames]);

  const goToPeak = useCallback(() => {
    if (peakFrameIndex >= 0) setCurrentFrameIndex(peakFrameIndex);
  }, [peakFrameIndex]);

  return {
    frames,
    currentFrame,
    currentFrameIndex,
    totalFrames,
    peakFrameIndex,
    progress,
    stageLabel,
    isPlaying,
    setIsPlaying,
    setFrameByProgress,
    goToFrame,
    goToPeak,
  };
}