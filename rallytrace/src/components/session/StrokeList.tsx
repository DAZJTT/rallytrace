import type { StrokeRep, StrokeStatus } from '../../data/types';
import './StrokeList.css';

interface StrokeListProps {
  strokes: StrokeRep[];
  selectedStrokeId: string | null;
  onSelect: (id: string) => void;
  onToggleStatus: (id: string, status: StrokeStatus) => void;
}

const STATUS_CONFIG: Record<StrokeStatus, { label: string; className: string }> = {
  VALID: { label: '有效', className: 'status-valid' },
  EXCLUDED: { label: '排除', className: 'status-excluded' },
  UNREVIEWED: { label: '待审核', className: 'status-unreviewed' },
};

export function StrokeList({ strokes, selectedStrokeId, onSelect, onToggleStatus }: StrokeListProps) {
  return (
    <div className="stroke-list">
      <h3 className="stroke-list-title">
        候选正手 <span className="stroke-list-count">{strokes.length}</span>
      </h3>
      <div className="stroke-list-items">
        {strokes.map((stroke) => {
          const isSelected = stroke.id === selectedStrokeId;
          const statusConfig = STATUS_CONFIG[stroke.userStatus];
          return (
            <div
              key={stroke.id}
              className={`stroke-item ${isSelected ? 'stroke-item--selected' : ''} ${stroke.userStatus === 'EXCLUDED' ? 'stroke-item--excluded' : ''}`}
              onClick={() => onSelect(stroke.id)}
            >
              <div className="stroke-item-header">
                <span className="stroke-item-id">#{stroke.id.toUpperCase()}</span>
                <span className={`stroke-item-status ${statusConfig.className}`}>
                  {statusConfig.label}
                </span>
              </div>
              <div className="stroke-item-info">
                <span>
                  峰值 {stroke.peakSec.toFixed(1)}s
                </span>
                <span>
                  置信 {stroke.detectionConfidence.toFixed(2)}
                </span>
              </div>
              <div className="stroke-item-bar">
                <div
                  className="stroke-item-bar-fill"
                  style={{ width: `${stroke.detectionConfidence * 100}%` }}
                />
              </div>
              {isSelected && (
                <div className="stroke-item-actions">
                  <button
                    className={`brutal-btn small ${stroke.userStatus === 'VALID' ? 'primary' : ''}`}
                    onClick={(e) => { e.stopPropagation(); onToggleStatus(stroke.id, 'VALID'); }}
                  >
                    有效
                  </button>
                  <button
                    className={`brutal-btn small ${stroke.userStatus === 'EXCLUDED' ? 'primary' : ''}`}
                    style={stroke.userStatus === 'EXCLUDED' ? { background: 'var(--color-danger)' } : {}}
                    onClick={(e) => { e.stopPropagation(); onToggleStatus(stroke.id, 'EXCLUDED'); }}
                  >
                    排除
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}