import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { PoseFrame, PoseReplayData } from '../data/types';
import poseTemplate from '../data/seed/pose_replay_template.json';

export function usePoseReplay(externalFrames?: PoseFrame[]) {
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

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
      PEAK_PROXY: '动作峰值',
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

  // 播放循环：以 ~30fps 推进帧
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = (ts: number) => {
      if (lastTsRef.current === 0) lastTsRef.current = ts;
      const delta = ts - lastTsRef.current;
      // 每 33ms（约 30fps）推进一帧
      if (delta >= 33) {
        lastTsRef.current = ts;
        setCurrentFrameIndex((prev) => {
          const next = prev + 1;
          if (next >= totalFrames) {
            // 播放结束，停止
            setIsPlaying(false);
            return prev;
          }
          return next;
        });
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    lastTsRef.current = 0;
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, totalFrames]);

  // 切换 frames 时重置到第一帧
  useEffect(() => {
    setCurrentFrameIndex(0);
    setIsPlaying(false);
  }, [externalFrames]);

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      // 如果在最后一帧，按播放时先回到第一帧
      if (!prev && currentFrameIndex >= totalFrames - 1) {
        setCurrentFrameIndex(0);
      }
      return !prev;
    });
  }, [currentFrameIndex, totalFrames]);

  const stepBackward = useCallback(() => {
    setIsPlaying(false);
    setCurrentFrameIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const stepForward = useCallback(() => {
    setIsPlaying(false);
    setCurrentFrameIndex((prev) => Math.min(totalFrames - 1, prev + 1));
  }, [totalFrames]);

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
    togglePlay,
    stepBackward,
    stepForward,
    setFrameByProgress,
    goToFrame,
    goToPeak,
  };
}
