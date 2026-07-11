import { Routes, Route } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { SetupGuide } from './pages/SetupGuide';
import { SessionWorkspace } from './pages/SessionWorkspace';
import { ComparePage } from './pages/ComparePage';
import { TrainingCardPage } from './pages/TrainingCardPage';
import { UploadPage } from './pages/UploadPage';
import { TimelinePage } from './pages/TimelinePage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/setup" element={<SetupGuide />} />
      <Route path="/upload" element={<UploadPage />} />
      <Route path="/session/:sessionId" element={<SessionWorkspace />} />
      <Route path="/compare" element={<ComparePage />} />
      <Route path="/training-card" element={<TrainingCardPage />} />
      <Route path="/timeline" element={<TimelinePage />} />
    </Routes>
  );
}