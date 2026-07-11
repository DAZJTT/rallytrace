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
  onProgressChange: (p: number) => void;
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
  READY: '#888',
  LOAD: '#2563eb',
  FORWARD_SWING: '#d97706',
  PEAK_PROXY: '#dc2626',
  FOLLOW_THROUGH: '#059669',
  RECOVERY: '#888',
};

export function PoseReplay({
  frames,
  currentFrame,
  currentFrameIndex,
  totalFrames,
  peakFrameIndex,
  progress: _progress,
  stageLabel,
  onProgressChange,
}: PoseReplayProps) {
  const viewBox = '0 0 1 1';
  const stageColor = currentFrame ? STAGE_COLORS[currentFrame.stage] ?? '#888' : '#888';

  return (
    <div className="pose-replay">
      <div className="pose-replay-header">
        <span>动作示意</span>
        <span className="pose-replay-stage" style={{ color: stageColor }}>
          {stageLabel}
        </span>
      </div>

      <div className="pose-replay-canvas">
        <svg viewBox={viewBox} className="pose-replay-svg">
          {/* 骨架连线 */}
          {currentFrame && BONE_CONNECTIONS.map(([from, to], i) => {
            const p1 = currentFrame.points[from];
            const p2 = currentFrame.points[to];
            if (!p1 || !p2) return null;
            return (
              <line
                key={i}
                x1={p1[0]}
                y1={p1[1]}
                x2={p2[0]}
                y2={p2[1]}
                stroke={stageColor}
                strokeWidth="0.008"
                strokeLinecap="round"
              />
            );
          })}

          {/* 关节节点 */}
          {currentFrame && Object.entries(currentFrame.points).map(([name, point]) => {
            const isWrist = name === 'rightWrist';
            return (
              <circle
                key={name}
                cx={point[0]}
                cy={point[1]}
                r={isWrist ? 0.018 : 0.012}
                fill={isWrist ? stageColor : '#fff'}
                stroke={stageColor}
                strokeWidth="0.004"
              />
            );
          })}

          {/* 峰值代理点标记 */}
          {currentFrame?.stage === 'PEAK_PROXY' && (
            <text
              x={0.5}
              y={0.08}
              textAnchor="middle"
              fontSize="0.04"
              fontWeight="900"
              fill="#dc2626"
            >
              ◆ 动作峰值代理点
            </text>
          )}
        </svg>

        <div className="pose-replay-disclaimer">
          ⚠️ 示意姿态，非真实三维测量
        </div>
      </div>

      {/* 时间轴 */}
      <div className="pose-replay-timeline">
        <input
          type="range"
          min={0}
          max={totalFrames - 1}
          value={currentFrameIndex}
          onChange={(e) => {
            const idx = Number(e.target.value);
            onProgressChange(idx / (totalFrames - 1));
          }}
          className="pose-replay-slider"
        />
        <div className="pose-replay-labels">
          <span>准备</span>
          <span>加载</span>
          <span>挥拍</span>
          <span
            className={currentFrameIndex === peakFrameIndex ? 'pose-replay-peak' : ''}
          >
            峰值
          </span>
          <span>随挥</span>
          <span>回位</span>
        </div>
        <div className="pose-replay-dots">
          {frames.map((f, i) => (
            <div
              key={i}
              className={`pose-replay-dot ${i === currentFrameIndex ? 'active' : ''} ${f.stage === 'PEAK_PROXY' ? 'peak' : ''}`}
              onClick={() => onProgressChange(i / (totalFrames - 1))}
              title={f.stage}
            />
          ))}
        </div>
      </div>
    </div>
  );
}