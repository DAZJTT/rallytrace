/**
 * 视频上传页面
 *
 * 功能：
 * - 上传视频文件并选择拍摄角度
 * - 处理完成后将结果存入 sessionStorage
 * - 自动跳转到 SessionWorkspace 展示分析结果
 *
 * 数据注入：
 * - 将 VideoProcessResult 转换为 TrainingSession + PoseFrame[]
 * - 存入 sessionStorage，SessionWorkspace 读取并展示
 */
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { VideoUploader } from '../components/upload/VideoUploader';
import type { TrainingSession, StrokeRep, PoseFrame, CaptureMode } from '../data/types';
import type { VideoProcessResult } from '../services/videoProcessor';
import './UploadPage.css';

/** sessionStorage 键名 */
const SESSION_KEY = 'rallytrace_uploaded_session';
const FRAMES_KEY = 'rallytrace_uploaded_frames';

/**
 * 将 VideoProcessResult 转换为 TrainingSession
 */
function buildSessionFromResult(
  result: VideoProcessResult,
  captureMode: CaptureMode
): TrainingSession {
  const strokes: StrokeRep[] = result.strokes.map((stroke, idx) => ({
    id: stroke.id,
    startSec: stroke.startSec,
    peakSec: stroke.peakSec,
    endSec: stroke.endSec,
    detectionConfidence: stroke.detectionConfidence,
    userStatus: 'UNREVIEWED',
    metrics: result.metrics[idx],
  }));

  return {
    id: 'uploaded',
    title: '上传视频分析',
    date: new Date().toISOString().slice(0, 10),
    captureMode,
    videoUrl: '',
    quality: result.quality,
    strokes,
  };
}

/**
 * 读取已上传的 session 数据
 * 供 SessionWorkspace 调用
 */
export function loadUploadedSession(): TrainingSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as TrainingSession) : null;
  } catch {
    return null;
  }
}

/**
 * 读取已上传的姿态帧数据
 * 供 SessionWorkspace 调用
 */
export function loadUploadedFrames(): PoseFrame[] | null {
  try {
    const raw = sessionStorage.getItem(FRAMES_KEY);
    return raw ? (JSON.parse(raw) as PoseFrame[]) : null;
  } catch {
    return null;
  }
}

export function UploadPage() {
  const navigate = useNavigate();

  const handleComplete = useCallback(
    (result: VideoProcessResult, captureMode: CaptureMode) => {
      // 将结果转换为 TrainingSession 并存入 sessionStorage
      const session = buildSessionFromResult(result, captureMode);
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        sessionStorage.setItem(FRAMES_KEY, JSON.stringify(result.frames));
      } catch {
        // sessionStorage 可能因容量不足而失败，此时降级为仅跳转
      }
      // 跳转到 SessionWorkspace
      navigate('/session/uploaded');
    },
    [navigate]
  );

  // 加载示例视频
  const handleLoadSample = useCallback(async () => {
    const { processVideo } = await import('../services/videoProcessor');
    try {
      // 获取示例视频
      const response = await fetch('/sample/tennis-forehand.mp4');
      const blob = await response.blob();
      const file = new File([blob], 'tennis-forehand.mp4', { type: 'video/mp4' });
      const result = await processVideo(file, 'SIDE_PROFILE');
      handleComplete(result, 'SIDE_PROFILE');
    } catch (e) {
      console.error('示例视频处理失败:', e);
      alert('示例视频处理失败，请检查网络连接或稍后重试。');
    }
  }, [handleComplete]);

  return (
    <Layout>
      <div className="upload-page">
        <h1 className="upload-page-title">上传视频</h1>
        <p className="upload-page-desc">
          上传训练视频，自动提取姿态、检测击球并计算指标。请按拍摄规范录制视频以获得最佳分析效果。
        </p>

        <div className="upload-page-notice">
          <h3>⚠️ 实验性功能</h3>
          <ul>
            <li>视频在浏览器本地处理，不会上传到服务器</li>
            <li>首次使用需下载 MediaPipe 模型（约 5MB）</li>
            <li>处理时间取决于视频时长，请耐心等待</li>
            <li>所有分析基于二维视频的代理指标，不是真实三维测量</li>
          </ul>
        </div>

        <div className="upload-page-sample">
          <button className="brutal-btn primary" onClick={handleLoadSample}>
            使用示例视频快速体验
          </button>
          <span className="upload-page-sample-hint">
            （Mixkit 免费素材：慢动作侧面跟踪拍摄，约 4.3MB，首次处理需下载 MediaPipe 模型）
          </span>
        </div>

        <div className="upload-page-uploader">
          <VideoUploader onComplete={handleComplete} />
        </div>
      </div>
    </Layout>
  );
}
