/**
 * 阶段对比叠加图
 *
 * 将两次击球的骨架叠加显示，用不同颜色区分，标注差异最大的关节。
 * 用于前后对比时直观展示动作变化。
 */
import type { PoseFrame, JointName } from '../../data/types';
import './PoseOverlay.css';

interface PoseOverlayProps {
  /** 基线帧 */
  baselineFrame: PoseFrame | null;
  /** 复测帧 */
  currentFrame: PoseFrame | null;
  /** 基线标签 */
  baselineLabel?: string;
  /** 复测标签 */
  currentLabel?: string;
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

/** 计算两点间欧氏距离 */
function distance(p1: [number, number] | undefined, p2: [number, number] | undefined): number {
  if (!p1 || !p2) return 0;
  return Math.sqrt((p1[0] - p2[0]) ** 2 + (p1[1] - p2[1]) ** 2);
}

/** 关节中文标签 */
const JOINT_LABELS: Record<JointName, string> = {
  head: '头部',
  leftShoulder: '左肩',
  rightShoulder: '右肩',
  leftElbow: '左肘',
  rightElbow: '右肘',
  leftWrist: '左腕',
  rightWrist: '右腕',
  leftHip: '左髋',
  rightHip: '右髋',
  leftKnee: '左膝',
  rightKnee: '右膝',
  leftAnkle: '左踝',
  rightAnkle: '右踝',
};

export function PoseOverlay({
  baselineFrame,
  currentFrame,
  baselineLabel = '基线',
  currentLabel = '复测',
}: PoseOverlayProps) {
  if (!baselineFrame || !currentFrame) {
    return (
      <div className="pose-overlay">
        <div className="pose-overlay-header">
          <span>叠加对比</span>
        </div>
        <div className="pose-overlay-empty">需要两帧数据才能叠加对比</div>
      </div>
    );
  }

  // 计算每个关节的差异
  const jointDiffs: Array<{ joint: JointName; diff: number; label: string }> = [];
  for (const jointName of Object.keys(JOINT_LABELS) as JointName[]) {
    const bp = baselineFrame.points[jointName];
    const cp = currentFrame.points[jointName];
    if (bp && cp) {
      jointDiffs.push({
        joint: jointName,
        diff: distance(bp, cp),
        label: JOINT_LABELS[jointName],
      });
    }
  }

  // 按差异排序，取最大 3 个
  const topDiffs = [...jointDiffs].sort((a, b) => b.diff - a.diff).slice(0, 3);
  const maxDiff = topDiffs[0]?.diff || 1;

  // 差异标注集合
  const highlightJoints = new Set(topDiffs.map((d) => d.joint));

  return (
    <div className="pose-overlay">
      <div className="pose-overlay-header">
        <span>叠加对比</span>
        <div className="pose-overlay-legend">
          <span className="pose-overlay-legend-item">
            <span className="pose-overlay-dot baseline"></span>
            {baselineLabel}
          </span>
          <span className="pose-overlay-legend-item">
            <span className="pose-overlay-dot current"></span>
            {currentLabel}
          </span>
        </div>
      </div>

      <div className="pose-overlay-canvas">
        <svg viewBox="0 0 1 1" className="pose-overlay-svg">
          {/* 基线骨架（灰色） */}
          {BONE_CONNECTIONS.map(([from, to], i) => {
            const p1 = baselineFrame.points[from];
            const p2 = baselineFrame.points[to];
            if (!p1 || !p2) return null;
            return (
              <line
                key={`base-${i}`}
                x1={p1[0]}
                y1={p1[1]}
                x2={p2[0]}
                y2={p2[1]}
                strokeWidth="0.008"
                strokeLinecap="round"
                strokeDasharray="0.02 0.015"
                style={{ stroke: 'var(--color-text-tertiary)' }}
              />
            );
          })}

          {/* 复测骨架（橙色） */}
          {BONE_CONNECTIONS.map(([from, to], i) => {
            const p1 = currentFrame.points[from];
            const p2 = currentFrame.points[to];
            if (!p1 || !p2) return null;
            return (
              <line
                key={`curr-${i}`}
                x1={p1[0]}
                y1={p1[1]}
                x2={p2[0]}
                y2={p2[1]}
                strokeWidth="0.008"
                strokeLinecap="round"
                style={{ stroke: 'var(--color-brand)' }}
              />
            );
          })}

          {/* 基线关节点 */}
          {Object.entries(baselineFrame.points).map(([name, point]) => (
            <circle
              key={`base-j-${name}`}
              cx={point[0]}
              cy={point[1]}
              r="0.012"
              strokeWidth="0.004"
              style={{ fill: 'var(--color-text-inverse)', stroke: 'var(--color-text-tertiary)' }}
            />
          ))}

          {/* 复测关节点（高亮差异最大的） */}
          {Object.entries(currentFrame.points).map(([name, point]) => {
            const isHighlight = highlightJoints.has(name as JointName);
            return (
              <circle
                key={`curr-j-${name}`}
                cx={point[0]}
                cy={point[1]}
                r={isHighlight ? 0.022 : 0.012}
                fill={isHighlight ? 'var(--color-coral)' : 'var(--color-brand)'}
                strokeWidth="0.004"
                style={{ stroke: 'var(--color-text-inverse)' }}
              />
            );
          })}

          {/* 差异连线（基线→复测） */}
          {topDiffs.map(({ joint }) => {
            const bp = baselineFrame.points[joint];
            const cp = currentFrame.points[joint];
            if (!bp || !cp) return null;
            return (
              <line
                key={`diff-${joint}`}
                x1={bp[0]}
                y1={bp[1]}
                x2={cp[0]}
                y2={cp[1]}
                strokeWidth="0.006"
                strokeDasharray="0.01 0.008"
                style={{ stroke: 'var(--color-coral)' }}
              />
            );
          })}
        </svg>

        <div className="pose-overlay-disclaimer">
          示意叠加，非精确三维测量
        </div>
      </div>

      {/* 差异最大的关节列表 */}
      <div className="pose-overlay-diffs">
        <div className="pose-overlay-diffs-title">差异最大的关节</div>
        <div className="pose-overlay-diffs-list">
          {topDiffs.map(({ joint, diff, label }, idx) => (
            <div
              key={joint}
              className="pose-overlay-diff-item"
              style={{ borderLeftColor: idx === 0 ? 'var(--color-coral)' : idx === 1 ? 'var(--status-warning)' : 'var(--status-neutral)' }}
            >
              <span className="pose-overlay-diff-rank">#{idx + 1}</span>
              <span className="pose-overlay-diff-name">{label}</span>
              <span className="pose-overlay-diff-value">
                偏移 {(diff * 100).toFixed(1)}%
              </span>
              <div className="pose-overlay-diff-bar">
                <div
                  className="pose-overlay-diff-bar-fill"
                  style={{
                    width: `${(diff / maxDiff) * 100}%`,
                    background: idx === 0 ? 'var(--color-coral)' : idx === 1 ? 'var(--status-warning)' : 'var(--status-neutral)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
