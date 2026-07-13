import { Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { MobileTabBar } from './MobileTabBar';
import './Layout.css';

interface LayoutProps {
  children: ReactNode;
}

/** 页面标题映射（移动端顶部紧凑栏显示） */
const PAGE_TITLES: Record<string, string> = {
  '/': '首页',
  '/setup': '拍摄引导',
  '/upload': '上传视频',
  '/compare': '前后对比',
  '/training-card': '训练计划',
  '/timeline': '训练时间线',
};

/** 根据路径获取移动端顶部标题 */
function getMobileTitle(pathname: string): string {
  if (pathname.startsWith('/session')) return '分析结果';
  return PAGE_TITLES[pathname] ?? 'RallyTrace';
}

export function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    if (path === '/session') return location.pathname.startsWith('/session');
    return location.pathname.startsWith(path);
  };

  const mobileTitle = getMobileTitle(location.pathname);

  return (
    <div className="layout">
      {/* 桌面端顶部导航栏（≥769px 横排） */}
      <header className="layout-header">
        <Link to="/" className="layout-logo" aria-label="RallyTrace 首页">
          <span className="layout-logo-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="22" height="22">
              <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="3" />
              <path d="M3 16 Q16 6 29 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2 3" />
              <path d="M3 16 Q16 26 29 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2 3" />
            </svg>
          </span>
          <span className="layout-logo-text">RallyTrace</span>
        </Link>
        <nav className="layout-nav" aria-label="主导航">
          <Link to="/" className={isActive('/') ? 'active' : ''}>首页</Link>
          <Link to="/setup" className={isActive('/setup') ? 'active' : ''}>拍摄引导</Link>
          <Link to="/upload" className={isActive('/upload') ? 'active' : ''}>上传视频</Link>
          <Link to="/session/session-baseline" className={isActive('/session') ? 'active' : ''}>分析结果</Link>
          <Link to="/training-card" className={isActive('/training-card') ? 'active' : ''}>训练计划</Link>
          <Link to="/timeline" className={isActive('/timeline') ? 'active' : ''}>训练时间线</Link>
        </nav>
      </header>

      {/* 移动端顶部紧凑栏（≤768px 仅显示 Logo + 当前页面标题） */}
      <header className="layout-mobile-header" aria-label="移动端顶部栏">
        <Link to="/" className="layout-mobile-logo" aria-label="RallyTrace 首页">
          <span className="layout-mobile-logo-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="18" height="18">
              <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="3" />
              <path d="M3 16 Q16 6 29 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2 3" />
              <path d="M3 16 Q16 26 29 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2 3" />
            </svg>
          </span>
          <span className="layout-mobile-logo-text">RallyTrace</span>
        </Link>
        <span className="layout-mobile-title">{mobileTitle}</span>
      </header>

      <main className="layout-main">{children}</main>

      {/* 移动端底部 Tab Bar（≤768px） */}
      <MobileTabBar />
    </div>
  );
}
