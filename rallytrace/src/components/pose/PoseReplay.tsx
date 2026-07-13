/**
 * 姿态回放组件
 *
 * 支持两种模式：
 * 1. 视频叠加模式（videoUrl 提供）：
 *    - 原视频按正常速度播放
 *    - 骨架叠加在视频上方，随视频 currentTime 自动同步
 *    - 播放/暂停控制视频本身
 *    - 进度条拖拽 = 设置视频 currentTime
 * 2. 纯骨架模式（无视频）：深色背景上显示示意骨架，按 30fps 步进
 */
import { useRef, useState, useCallback, useEffect } from 'react';
import type { PoseFrame, JointName } from '../../data/types';
import './PoseReplay.css';

interface PoseReplayProps {
  frames: PoseFrame[];
  currentFrame: PoseFrame | null;
  currentFrameIndex: number;
  totalFrames: number;
  peakFrameIndex: number;
  progress: number;
  stageLabel: string;
  isPlaying: boolean;
  onProgressChange: (p: number) => void;
  onTogglePlay: () => void;
  onStepBackward: () => void;
  onStepForward: () => void;
  videoUrl?: string | null;
}

const BONE_CONNECTIONS: [JointName, JointName][] = [
  ['head', 'leftShoulder'],
  ['head', 'rightShoulder'],
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['leftKnee', 'leftAnkle'],
  ['rightHip', 'rightKnee'],
  ['rightKnee', 'rightAnkle'],
];

const STAGE_COLORS: Record<string, string> = {
  READY: 'var(--status-neutral)',
  LOAD: 'var(--color-cobalt)',
  FORWARD_SWING: 'var(--status-warning)',
  PEAK_PROXY: 'var(--status-danger)',
  FOLLOW_THROUGH: 'var(--status-success)',
  RECOVERY: 'var(--status-neutral)',
};

const STAGE_LABELS: Record<string, string> = {
  READY: '准备',
  LOAD: '加载',
  FORWARD_SWING: '向前挥拍',
  PEAK_PROXY: '动作峰值',
  FOLLOW_THROUGH: '随挥',
  RECOVERY: '回位',
};

/** 根据视频时间（秒）在 frames 中找到最接近的帧索引 */
function findFrameIndexByTime(frames: PoseFrame[], timeSec: number): number {
  if (frames.length === 0) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < frames.length; i++) {
    const d = Math.abs(frames[i].t - timeSec);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function PoseReplay({
  frames,
  currentFrame: externalFrame,
  currentFrameIndex: externalIdx,
  totalFrames,
  peakFrameIndex,
  progress: _progress,
  stageLabel: externalLabel,
  isPlaying: externalPlaying,
  onProgressChange,
  onTogglePlay: externalToggle,
  onStepBackward: externalStepBack,
  onStepForward: externalStepFwd,
  videoUrl,
}: PoseReplayProps) {
  const hasVideo = !!videoUrl;

  // 视频模式下的内部状态
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [syncedFrameIdx, setSyncedFrameIdx] = useState(0);
  // 横屏全屏模式（仅 CSS 切换，不改变 usePoseReplay 逻辑）
  const [isFullscreen, setIsFullscreen] = useState(false);
  // 视频宽高比（width/height），用于动态设置容器 aspect-ratio，
  // 使容器和视频画面完全重合，骨架坐标（0-1 归一化）就能和视频对齐
  const [videoAspect, setVideoAspect] = useState(16 / 9);
  // rVFC 回调 ID（用于取消）
  const rvfcRef = useRef<number | null>(null);
  // 当前显示时间（秒），用于显示 UI；骨架帧索引由 rVFC 高频更新
  const [videoTime, setVideoTime] = useState(0);

  // 视频模式：用 requestVideoFrameCallback 高频同步骨架
  // rVFC 在每个视频帧被提交到合成器时触发（约 30fps），
  // 比 onTimeUpdate（4-66Hz 不稳定）更流畅，且能保证骨架和视频帧同步
  const syncFrameByVideoTime = useCallback(() => {
    const v = videoRef.current;
    if (!v || frames.length === 0) return;
    const idx = findFrameIndexByTime(frames, v.currentTime);
    setSyncedFrameIdx(idx);
    setVideoTime(v.currentTime);
  }, [frames]);

  // 启动/停止 rVFC 循环
  const startRvfcLoop = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    // 支持时用 rVFC（更流畅），否则回退到 onTimeUpdate
    if (!('requestVideoFrameCallback' in v)) return;
    const tick = () => {
      syncFrameByVideoTime();
      rvfcRef.current = (v as HTMLVideoElement & {
        requestVideoFrameCallback: (cb: () => void) => number;
      }).requestVideoFrameCallback(tick);
    };
    rvfcRef.current = (v as HTMLVideoElement & {
      requestVideoFrameCallback: (cb: () => void) => number;
    }).requestVideoFrameCallback(tick);
  }, [syncFrameByVideoTime]);

  const stopRvfcLoop = useCallback(() => {
    const v = videoRef.current;
    if (v && rvfcRef.current !== null && 'requestVideoFrameCallback' in v) {
      (v as HTMLVideoElement & {
        cancelVideoFrameCallback: (id: number) => void;
      }).cancelVideoFrameCallback(rvfcRef.current);
    }
    rvfcRef.current = null;
  }, []);

  // 视频模式：播放/暂停
  const handleTogglePlay = useCallback(() => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    } else {
      externalToggle();
    }
  }, [hasVideo, externalToggle]);

  // 视频播放状态同步：播放时启动 rVFC 循环，暂停时停止
  const handlePlay = useCallback(() => {
    setVideoPlaying(true);
    startRvfcLoop();
  }, [startRvfcLoop]);
  const handlePause = useCallback(() => {
    setVideoPlaying(false);
    stopRvfcLoop();
    // 暂停时同步一次，确保骨架停在准确位置
    syncFrameByVideoTime();
  }, [stopRvfcLoop, syncFrameByVideoTime]);

  // onTimeUpdate 作为 rVFC 不可用时的回退（以及 seek 后的兜底）
  const handleTimeUpdate = useCallback(() => {
    // 只在暂停时主动同步（播放时由 rVFC 驱动）
    const v = videoRef.current;
    if (!v || v.paused) {
      syncFrameByVideoTime();
    }
  }, [syncFrameByVideoTime]);

  // 视频模式：进度条拖拽 = 设置 video.currentTime
  const handleSliderChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v || frames.length === 0) return;
      const idx = Number(e.target.value);
      const targetTime = frames[idx]?.t ?? 0;
      v.currentTime = targetTime;
      setSyncedFrameIdx(idx);
    } else {
      onProgressChange(Number(e.target.value) / (totalFrames - 1));
    }
  }, [hasVideo, frames, totalFrames, onProgressChange]);

  // 视频模式：逐帧
  const handleStepBack = useCallback(() => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v) return;
      v.pause();
      const newIdx = Math.max(0, syncedFrameIdx - 1);
      v.currentTime = frames[newIdx]?.t ?? 0;
    } else {
      externalStepBack();
    }
  }, [hasVideo, syncedFrameIdx, frames, externalStepBack]);

  const handleStepFwd = useCallback(() => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v) return;
      v.pause();
      const newIdx = Math.min(totalFrames - 1, syncedFrameIdx + 1);
      v.currentTime = frames[newIdx]?.t ?? 0;
    } else {
      externalStepFwd();
    }
  }, [hasVideo, syncedFrameIdx, frames, totalFrames, externalStepFwd]);

  // 视频结束自动暂停
  const handleEnded = useCallback(() => {
    setVideoPlaying(false);
    stopRvfcLoop();
  }, [stopRvfcLoop]);

  // 视频元数据加载后，获取宽高比以对齐骨架
  const handleLoadedMetadata = useCallback(() => {
    const v = videoRef.current;
    if (v && v.videoWidth > 0) {
      setVideoAspect(v.videoWidth / v.videoHeight);
    }
  }, []);

  // 确定当前显示的帧和状态
  const activeFrameIdx = hasVideo ? syncedFrameIdx : externalIdx;
  const activeFrame = hasVideo ? (frames[syncedFrameIdx] ?? null) : externalFrame;
  const activePlaying = hasVideo ? videoPlaying : externalPlaying;
  const stageLabel = hasVideo
    ? (activeFrame ? (STAGE_LABELS[activeFrame.stage] ?? activeFrame.stage) : '')
    : externalLabel;
  const stageColor = activeFrame
    ? (STAGE_COLORS[activeFrame.stage] ?? 'var(--status-neutral)')
    : 'var(--status-neutral)';

  // 点击帧点跳转
  const handleDotClick = useCallback((i: number) => {
    if (hasVideo) {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = frames[i]?.t ?? 0;
      setSyncedFrameIdx(i);
    } else {
      onProgressChange(i / (totalFrames - 1));
    }
  }, [hasVideo, frames, totalFrames, onProgressChange]);

  // 视频加载后设置第一帧
  useEffect(() => {
    if (hasVideo && videoRef.current) {
      videoRef.current.currentTime = frames[0]?.t ?? 0;
    }
  }, [hasVideo, frames]);

  // 组件卸载时清理 rVFC
  useEffect(() => {
    return () => stopRvfcLoop();
  }, [stopRvfcLoop]);

  // 全屏模式下锁定 body 滚动
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [isFullscreen]);

  // 页面切后台时暂停视频播放（§8.3 资源释放）
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        setVideoPlaying(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  return (
    <div className={`pose-replay ${isFullscreen ? 'pose-replay-fullscreen' : ''}`}>
      <div className="pose-replay-header">
        <span>{hasVideo ? '视频骨架叠加' : '动作示意'}</span>
        <span className="pose-replay-stage" style={{ color: stageColor }}>
          {stageLabel}
        </span>
        <button
          className="pose-replay-fullscreen-btn"
          onClick={() => setIsFullscreen((v) => !v)}
          aria-label={isFullscreen ? '退出全屏' : '全屏查看'}
          title={isFullscreen ? '退出全屏' : '全屏查看'}
        >
          {isFullscreen ? '×' : '⛶'}
        </button>
      </div>

      <div
        className={`pose-replay-canvas ${hasVideo ? 'has-video' : ''}`}
        style={hasVideo ? { aspectRatio: String(videoAspect) } : undefined}
      >
        {hasVideo && (
          <video
            ref={videoRef}
            className="pose-replay-video"
            src={videoUrl ?? undefined}
            muted
            playsInline
            preload="auto"
            onTimeUpdate={handleTimeUpdate}
            onPlay={handlePlay}
            onPause={handlePause}
            onEnded={handleEnded}
            onLoadedMetadata={handleLoadedMetadata}
          />
        )}
        <svg
          viewBox="0 0 1 1"
          className="pose-replay-svg"
          preserveAspectRatio={hasVideo ? 'none' : 'xMidYMid meet'}
        >
          {/* 发光滤镜定义 */}
          <defs>
            <filter id="pose-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="0.004" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 骨架连线 - 双层描边 */}
          {activeFrame && BONE_CONNECTIONS.map(([from, to], i) => {
            const p1 = activeFrame.points[from];
            const p2 = activeFrame.points[to];
            if (!p1 || !p2) return null;
            return (
              <g key={`bone-${i}`}>
                {/* 外层：粗深色轮廓，提供辨识度 */}
                <line
                  x1={p1[0]}
                  y1={p1[1]}
                  x2={p2[0]}
                  y2={p2[1]}
                  stroke="#000000"
                  strokeWidth={hasVideo ? 0.008 : 0.012}
                  strokeLinecap="round"
                  opacity={0.6}
                />
                {/* 内层：细亮色高光，阶段色 + 发光 */}
                <line
                  x1={p1[0]}
                  y1={p1[1]}
                  x2={p2[0]}
                  y2={p2[1]}
                  stroke={stageColor}
                  strokeWidth={hasVideo ? 0.003 : 0.005}
                  strokeLinecap="round"
                  filter="url(#pose-glow)"
                />
              </g>
            );
          })}

          {/* 关节节点 - 环形结构 */}
          {activeFrame && Object.entries(activeFrame.points).map(([name, point]) => {
            const isWrist = name === 'rightWrist';
            const outerR = isWrist ? (hasVideo ? 0.011 : 0.016) : (hasVideo ? 0.007 : 0.010);
            const innerR = isWrist ? (hasVideo ? 0.006 : 0.009) : (hasVideo ? 0.004 : 0.006);
            return (
              <g key={`joint-${name}`}>
                {/* 外环：深色描边 */}
                <circle
                  cx={point[0]}
                  cy={point[1]}
                  r={outerR}
                  fill="#000000"
                  opacity={0.6}
                />
                {/* 内环：亮色实心 + 发光 */}
                <circle
                  cx={point[0]}
                  cy={point[1]}
                  r={innerR}
                  fill={stageColor}
                  filter="url(#pose-glow)"
                />
              </g>
            );
          })}

          {/* 峰值代理点标记 */}
          {activeFrame?.stage === 'PEAK_PROXY' && (
            <text
              x={0.5}
              y={0.04}
              textAnchor="middle"
              fontSize="0.028"
              fontWeight="900"
              style={{ fill: 'var(--status-danger)', filter: 'url(#pose-glow)' }}
            >
              ◆ 动作峰值
            </text>
          )}
        </svg>

        {!hasVideo && (
          <div className="pose-replay-disclaimer">
            示意姿态，非真实三维测量
          </div>
        )}
      </div>

      {/* 播放控制 */}
      <div className="pose-replay-controls">
        <div className="pose-replay-buttons">
          <button
            className="pose-replay-btn step"
            onClick={handleStepBack}
            disabled={activeFrameIdx === 0}
            title="上一帧"
            aria-label="上一帧"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M11 2L4 7l7 5V2z" fill="currentColor"/>
              <rect x="2" y="2" width="1.5" height="10" fill="currentColor"/>
            </svg>
          </button>
          <button
            className="pose-replay-btn play"
            onClick={handleTogglePlay}
            title={activePlaying ? '暂停' : '播放'}
            aria-label={activePlaying ? '暂停' : '播放'}
          >
            {activePlaying ? (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <rect x="3" y="2" width="3.5" height="12" fill="currentColor" rx="1"/>
                <rect x="9.5" y="2" width="3.5" height="12" fill="currentColor" rx="1"/>
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M3 2v12l10-6L3 2z" fill="currentColor"/>
              </svg>
            )}
          </button>
          <button
            className="pose-replay-btn step"
            onClick={handleStepFwd}
            disabled={activeFrameIdx >= totalFrames - 1}
            title="下一帧"
            aria-label="下一帧"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M3 2l7 5-7 5V2z" fill="currentColor"/>
              <rect x="10.5" y="2" width="1.5" height="10" fill="currentColor"/>
            </svg>
          </button>
        </div>

        <div className="pose-replay-frame-info">
          第 {activeFrameIdx + 1} / {totalFrames} 帧
          {hasVideo && (
            <span className="pose-replay-time">
              {' '}{videoTime.toFixed(1)}秒
            </span>
          )}
        </div>
      </div>

      {/* 时间轴 */}
      <div className="pose-replay-timeline">
        <input
          type="range"
          min={0}
          max={totalFrames - 1}
          value={activeFrameIdx}
          onChange={handleSliderChange}
          className="pose-replay-slider"
        />
        <div className="pose-replay-labels">
          <span>准备</span>
          <span>加载</span>
          <span>挥拍</span>
          <span className={activeFrameIdx === peakFrameIndex ? 'pose-replay-peak' : ''}>
            峰值
          </span>
          <span>随挥</span>
          <span>回位</span>
        </div>
        <div className="pose-replay-dots">
          {frames.map((f, i) => (
            <div
              key={i}
              className={`pose-replay-dot ${i === activeFrameIdx ? 'active' : ''} ${f.stage === 'PEAK_PROXY' ? 'peak' : ''}`}
              onClick={() => handleDotClick(i)}
              title={f.stage}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
