/**
 * 移动端底部 Tab Bar
 *
 * ≤768px 显示，5 项：首页 / 拍摄 / 上传 / 时间线 / 计划
 * active 态：荧光色 + 顶部 3px 荧光条（与桌面 active 下划线视觉语义一致）
 * /session/:id 和 /compare 不进底部导航
 */
import { Link, useLocation } from 'react-router-dom';
import './MobileTabBar.css';

interface TabItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const TABS: TabItem[] = [
  {
    to: '/',
    label: '首页',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M3 11 L12 3 L21 11 L21 21 L14 21 L14 14 L10 14 L10 21 L3 21 Z" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    to: '/setup',
    label: '拍摄',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M3 7 L7 7 L9 4 L15 4 L17 7 L21 7 L21 19 L3 19 Z" strokeLinejoin="round" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    ),
  },
  {
    to: '/upload',
    label: '上传',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M12 4 L12 16 M7 9 L12 4 L17 9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 16 L4 20 L20 20 L20 16" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    to: '/timeline',
    label: '时间线',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M3 21 L3 3 M3 21 L21 21 M7 17 L7 13 M12 17 L12 9 M17 17 L17 5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    to: '/training-card',
    label: '计划',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
        <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </svg>
    ),
  },
];

export function MobileTabBar() {
  const location = useLocation();
  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <nav className="mobile-tab-bar" aria-label="主导航">
      {TABS.map((tab) => {
        const active = isActive(tab.to);
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={`mobile-tab-item ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
            aria-label={tab.label}
          >
            <span className="mobile-tab-icon" aria-hidden="true">{tab.icon}</span>
            <span className="mobile-tab-label">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
