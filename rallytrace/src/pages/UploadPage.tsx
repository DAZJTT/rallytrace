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
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { FloatingNav } from '../components/layout/FloatingNav';
import { VideoUploader } from '../components/upload/VideoUploader';
import type { TrainingSession, StrokeRep, PoseFrame, CaptureMode } from '../data/types';
import { processVideo, type VideoProcessResult, type ProcessStage } from '../services/videoProcessor';
import { storeVideoFile } from '../services/videoStore';
import './UploadPage.css';

/** sessionStorage 键名 */
const SESSION_KEY = 'rallytrace_uploaded_session';
const FRAMES_KEY = 'rallytrace_uploaded_frames';

/**
 * 将 VideoProcessResult 转换为 TrainingSession
 *
 * 关键：把 DetectedStroke.stageFrames 转为 StrokeRep.stageFrameIndices，
 * 供 analyzeForehand 按索引精确切片 6 帧，避免多 stroke 视频取错帧。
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
    stageFrameIndices: Object.fromEntries(
      stroke.stageFrames.map((sf) => [sf.stage, sf.frameIndex])
    ),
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

const STAGE_LABELS: Record<ProcessStage, string> = {
  loading: '加载视频',
  extracting_pose: '提取姿态',
  detecting_strokes: '检测击球',
  calculating_metrics: '计算指标',
  done: '完成',
  error: '出错',
};

export function UploadPage() {
  const navigate = useNavigate();
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleStage, setSampleStage] = useState<ProcessStage | null>(null);
  const [sampleProgress, setSampleProgress] = useState(0);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const handleComplete = useCallback(
    (result: VideoProcessResult, captureMode: CaptureMode, videoFile?: File) => {
      // 保存原始视频文件到内存存储，供 SessionWorkspace 回放
      if (videoFile) {
        storeVideoFile(videoFile);
      }
      // 将结果转换为 TrainingSession 并存入 sessionStorage
      const session = buildSessionFromResult(result, captureMode);
      let storageFailed = false;
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        sessionStorage.setItem(FRAMES_KEY, JSON.stringify(result.frames));
      } catch (e) {
        // sessionStorage 可能因容量不足而失败
        storageFailed = true;
        console.error('sessionStorage 存储失败:', e);
      }
      if (storageFailed) {
        // 显式提示用户，而非静默回退到 seed 模板（避免用户误以为看到的是自己的分析）
        alert(
          '视频数据过大，无法保存到会话存储。\n\n' +
          '可能原因：视频过长或帧率过高导致帧数据超出 sessionStorage 5MB 上限。\n\n' +
          '建议：\n' +
          '- 使用更短的视频（< 10 秒）\n' +
          '- 或使用示例球员体验功能\n\n' +
          '点击确定返回上传页。'
        );
        return;
      }
      // 跳转到 SessionWorkspace
      navigate('/session/uploaded');
    },
    [navigate]
  );

  // 加载示例视频
  const handleLoadSample = useCallback(async () => {
    if (sampleLoading) return;
    setSampleLoading(true);
    setSampleError(null);
    setSampleStage('loading');
    setSampleProgress(0);
    try {
      // 获取示例视频（侧面拍摄）
      const response = await fetch('/sample/正式测试视频.mp4');
      if (!response.ok) throw new Error('示例视频下载失败');
      const blob = await response.blob();
      const file = new File([blob], '正式测试视频.mp4', { type: 'video/mp4' });
      const result = await processVideo(file, 'SIDE_PROFILE', (stage, progress) => {
        setSampleStage(stage);
        setSampleProgress(progress);
      });
      handleComplete(result, 'SIDE_PROFILE', file);
    } catch (e) {
      console.error('示例视频处理失败:', e);
      setSampleError(e instanceof Error ? e.message : '示例视频处理失败');
    } finally {
      setSampleLoading(false);
    }
  }, [handleComplete, sampleLoading]);

  return (
    <Layout>
      <div className="upload-page">
        <h1 className="upload-page-title">上传视频</h1>
        <p className="upload-page-desc">
          上传训练视频，自动提取姿态、检测击球并计算指标。请按拍摄规范录制视频以获得最佳分析效果。
        </p>

        <div className="upload-page-notice">
          <h3>实验性功能</h3>
          <ul>
            <li>视频在浏览器本地处理，不会上传到服务器</li>
            <li>首次使用需下载 MediaPipe 模型（约 5MB）</li>
            <li>处理时间取决于视频时长，请耐心等待</li>
            <li>所有分析基于二维视频的代理指标，不是真实三维测量</li>
          </ul>
        </div>

        <div className="upload-page-sample">
          <button
            className="brutal-btn primary"
            onClick={handleLoadSample}
            disabled={sampleLoading}
          >
            {sampleLoading ? '处理中...' : '使用示例视频快速体验'}
          </button>
          <span className="upload-page-sample-hint">
            （侧面拍摄示例视频，首次处理需下载 MediaPipe 模型约 5MB）
          </span>
          {sampleLoading && sampleStage && (
            <div className="upload-page-sample-progress">
              <div className="upload-page-sample-progress-header">
                <span>{STAGE_LABELS[sampleStage]}</span>
                <span>{Math.round(sampleProgress * 100)}%</span>
              </div>
              <div className="upload-page-sample-progress-bar">
                <div
                  className="upload-page-sample-progress-fill"
                  style={{ width: `${sampleProgress * 100}%` }}
                />
              </div>
            </div>
          )}
          {sampleError && (
            <div className="upload-page-sample-error">
              示例视频处理失败：{sampleError}
              <button
                className="brutal-btn small"
                onClick={() => { setSampleError(null); }}
              >
                关闭
              </button>
            </div>
          )}
        </div>

        <div className="upload-page-uploader">
          <VideoUploader onComplete={handleComplete} />
        </div>
      </div>
      <FloatingNav prevTo="/setup" prevLabel="拍摄引导" nextTo="/session/session-baseline" nextLabel="分析结果" />
    </Layout>
  );
}
