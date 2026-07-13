import { Routes, Route } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { HomePage } from './pages/HomePage';
import { SetupGuide } from './pages/SetupGuide';

// 懒加载非首屏页面（§11.1）— 减小首屏 JS bundle
const UploadPage = lazy(() => import('./pages/UploadPage').then((m) => ({ default: m.UploadPage })));
const SessionWorkspace = lazy(() => import('./pages/SessionWorkspace').then((m) => ({ default: m.SessionWorkspace })));
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })));
const TrainingCardPage = lazy(() => import('./pages/TrainingCardPage').then((m) => ({ default: m.TrainingCardPage })));
const TimelinePage = lazy(() => import('./pages/TimelinePage').then((m) => ({ default: m.TimelinePage })));

/** 懒加载 fallback — brutal-card 骨架屏 */
function PageSkeleton() {
  return (
    <div className="brutal-card" style={{ minHeight: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-label-md)', color: 'var(--color-text-tertiary)' }}>
        加载中...
      </span>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/setup" element={<SetupGuide />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/session/:sessionId" element={<SessionWorkspace />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/training-card" element={<TrainingCardPage />} />
        <Route path="/timeline" element={<TimelinePage />} />
      </Routes>
    </Suspense>
  );
}
