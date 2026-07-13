/**
 * Neubrutalism 风格的视频上传组件
 *
 * 功能：
 * - 拖拽或点击上传视频文件
 * - 选择拍摄角度（REAR_OBLIQUE_45 或 SIDE_PROFILE）
 * - 显示处理进度（各阶段进度条）
 * - 处理完成后回调返回 VideoProcessResult
 */
import { useState, useCallback, useRef } from 'react';
import type { CaptureMode } from '../../data/types';
import {
  processVideo,
  type VideoProcessResult,
  type ProcessStage,
} from '../../services/videoProcessor';
import './VideoUploader.css';

interface VideoUploaderProps {
  onComplete: (result: VideoProcessResult, captureMode: CaptureMode, videoFile?: File) => void;
}

const STAGE_LABELS: Record<ProcessStage, string> = {
  loading: '加载视频',
  extracting_pose: '提取姿态',
  detecting_strokes: '检测击球',
  calculating_metrics: '计算指标',
  done: '完成',
  error: '出错',
};

export function VideoUploader({ onComplete }: VideoUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [captureMode, setCaptureMode] = useState<CaptureMode>('REAR_OBLIQUE_45');
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStage, setCurrentStage] = useState<ProcessStage | null>(null);
  const [stageProgress, setStageProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('video/')) {
      setSelectedFile(file);
      setError(null);
    } else {
      setError('请上传视频文件');
    }
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
    }
  }, []);

  const handleClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleProcess = useCallback(async () => {
    if (!selectedFile) return;
    setIsProcessing(true);
    setError(null);
    setCurrentStage('loading');
    setStageProgress(0);

    try {
      const result = await processVideo(selectedFile, captureMode, (stage, progress) => {
        setCurrentStage(stage);
        setStageProgress(progress);
      });
      onComplete(result, captureMode, selectedFile);
    } catch (err) {
      const message = err instanceof Error ? err.message : '处理失败';
      setError(message);
      setCurrentStage('error');
    } finally {
      setIsProcessing(false);
    }
  }, [selectedFile, captureMode, onComplete]);

  return (
    <div className="video-uploader">
      {/* 拖拽上传区 */}
      <div
        className={`uploader-dropzone ${isDragging ? 'dragging' : ''} ${selectedFile ? 'has-file' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleClick}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={handleFileSelect}
          aria-label="选择视频文件"
          style={{ display: 'none' }}
        />
        {selectedFile ? (
          <div className="uploader-file-info">
            <span className="uploader-file-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M3 9 L7 9 L8 7 L11 7 L12 9" />
                <path d="M10 14 L14 12 L14 16 Z" />
              </svg>
            </span>
            <span className="uploader-file-name">{selectedFile.name}</span>
            <span className="uploader-file-size">
              {(selectedFile.size / 1024 / 1024).toFixed(1)} MB
            </span>
          </div>
        ) : (
          <div className="uploader-placeholder">
            <span className="uploader-placeholder-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7 L3 19 a2 2 0 0 0 2 2 L19 21 a2 2 0 0 0 2 -2 L21 9 a2 2 0 0 0 -2 -2 L13 7 L11 5 L5 5 a2 2 0 0 0 -2 2 Z" />
                <path d="M12 12 L12 17" />
                <path d="M9.5 14.5 L12 12 L14.5 14.5" />
              </svg>
            </span>
            <span className="uploader-placeholder-text">拖拽视频到此处或点击选择</span>
            <span className="uploader-placeholder-hint">支持 MP4 / WebM / MOV</span>
          </div>
        )}
      </div>

      {/* 拍摄角度选择 */}
      <div className="uploader-mode-section">
        <label className="uploader-label">拍摄角度</label>
        <div className="uploader-mode-options">
          <button
            className={`uploader-mode-btn ${captureMode === 'REAR_OBLIQUE_45' ? 'active' : ''}`}
            onClick={() => setCaptureMode('REAR_OBLIQUE_45')}
            disabled={isProcessing}
          >
            后侧 45°
          </button>
          <button
            className={`uploader-mode-btn ${captureMode === 'SIDE_PROFILE' ? 'active' : ''}`}
            onClick={() => setCaptureMode('SIDE_PROFILE')}
            disabled={isProcessing}
          >
            侧面正拍
          </button>
        </div>
      </div>

      {/* 处理进度 */}
      {isProcessing && currentStage && (
        <div className="uploader-progress">
          <div className="uploader-progress-header">
            <span className="uploader-progress-stage">
              {STAGE_LABELS[currentStage]}
            </span>
            <span className="uploader-progress-value">
              {Math.round(stageProgress * 100)}%
            </span>
          </div>
          <div className="uploader-progress-bar">
            <div
              className="uploader-progress-fill"
              style={{ width: `${stageProgress * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* 错误提示 */}
      {error && (
        <div className="uploader-error">
          {error}
        </div>
      )}

      {/* 处理按钮 */}
      <button
        className="brutal-btn primary uploader-process-btn"
        onClick={handleProcess}
        disabled={!selectedFile || isProcessing}
      >
        {isProcessing ? '处理中...' : '开始分析'}
      </button>
    </div>
  );
}
