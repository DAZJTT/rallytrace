/**
 * 悬浮导航组件
 *
 * 固定在屏幕右下角，提供"上一步"和"下一步"跳转按钮。
 * 用于引导用户按流程浏览：首页 → 拍摄引导 → 上传视频 → 分析结果 → 训练计划 → 训练时间线
 */
import { Link } from 'react-router-dom';
import './FloatingNav.css';

interface FloatingNavProps {
  prevTo?: string;
  prevLabel?: string;
  nextTo?: string;
  nextLabel?: string;
}

export function FloatingNav({ prevTo, prevLabel, nextTo, nextLabel }: FloatingNavProps) {
  // 如果都没有，不渲染
  if (!prevTo && !nextTo) return null;

  return (
    <div className="floating-nav">
      {prevTo && (
        <Link to={prevTo} className="floating-nav-btn floating-nav-prev">
          <span className="floating-nav-arrow" aria-hidden="true">←</span>
          <span className="floating-nav-text">{prevLabel ?? '上一步'}</span>
        </Link>
      )}
      {nextTo && (
        <Link to={nextTo} className="floating-nav-btn floating-nav-next primary">
          <span className="floating-nav-text">{nextLabel ?? '下一步'}</span>
          <span className="floating-nav-arrow" aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}
