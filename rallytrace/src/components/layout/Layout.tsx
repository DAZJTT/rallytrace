import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import './Layout.css';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="layout">
      <header className="layout-header">
        <Link to="/" className="layout-logo">
          <span className="layout-logo-icon">🎾</span>
          RallyTrace
        </Link>
        <nav className="layout-nav">
          <Link to="/">首页</Link>
          <Link to="/upload">上传视频</Link>
          <Link to="/setup">拍摄引导</Link>
          <Link to="/session/session-baseline">示例球员</Link>
          <Link to="/compare">前后对比</Link>
          <Link to="/timeline">进度时间线</Link>
        </nav>
      </header>
      <main className="layout-main">{children}</main>
    </div>
  );
}