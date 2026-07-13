/**
 * 移动端 Sticky Action Bar
 *
 * 仅 ≤768px 显示，固定在底部 Tab Bar 上方。
 * 承接页面核心操作按钮（如"对比 →"、"保存训练重点"）。
 * 避免核心操作被页面滚动淹没或被软键盘遮挡。
 */
import type { ReactNode } from 'react';
import './MobileActionBar.css';

interface MobileActionBarProps {
  children: ReactNode;
}

export function MobileActionBar({ children }: MobileActionBarProps) {
  return (
    <div className="mobile-action-bar" role="region" aria-label="操作栏">
      {children}
    </div>
  );
}
