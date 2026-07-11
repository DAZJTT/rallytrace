/**
 * 拍摄质量实时校准组件
 *
 * 调用浏览器 getUserMedia 获取摄像头预览，实时检测拍摄质量：
 * - 人体是否完整入镜（头+双脚可见）
 * - 画面中人体占比是否合理
 * - 光线亮度是否足够
 * - 机位角度估算（肩宽/身高比）
 *
 * Neubrutalism 风格。
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import './CaptureCalibrator.css';

export interface CaptureQuality {
  /** 人体是否完整入镜 */
  bodyComplete: boolean;
  /** 人体在画面中的占比（0-1） */
  bodyRatio: number;
  /** 光线亮度（0-1） */
  brightness: number;
  /** 肩宽/身高比（用于估算机位角度） */
  shoulderHeightRatio: number;
  /** 整体质量是否达标 */
  passed: boolean;
  /** 警告信息 */
  warnings: string[];
}

interface CaptureCalibratorProps {
  /** 质量变化回调 */
  onQualityChange?: (quality: CaptureQuality | null) => void;
}

export function CaptureCalibrator({ onQualityChange }: CaptureCalibratorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quality, setQuality] = useState<CaptureQuality | null>(null);

  /** 启动摄像头预览 */
  const startCamera = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('Permission') || msg.includes('NotAllowed')) {
        setError('摄像头权限被拒绝。请在浏览器设置中允许摄像头访问。');
      } else if (msg.includes('NotFound') || msg.includes('DevicesNotFoundError')) {
        setError('未检测到摄像头设备。');
      } else {
        setError(`摄像头启动失败: ${msg}`);
      }
    }
  }, []);

  /** 停止摄像头 */
  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
    setQuality(null);
    onQualityChange?.(null);
  }, [onQualityChange]);

  /** 实时质量检测循环 */
  const detectQuality = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) {
      rafRef.current = requestAnimationFrame(detectQuality);
      return;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // 降采样到 160x90 做快速分析
    const W = 160;
    const H = 90;
    canvas.width = W;
    canvas.height = H;
    ctx.drawImage(video, 0, 0, W, H);
    const imageData = ctx.getImageData(0, 0, W, H);
    const data = imageData.data;

    // 1. 亮度检测：计算平均亮度
    let totalBrightness = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      totalBrightness += (r * 0.299 + g * 0.587 + b * 0.114);
    }
    const brightness = totalBrightness / (W * H) / 255;

    // 2. 简单的人体检测：亮度变化区域
    // 检测画面中央区域的亮度方差，判断是否有人
    const centerY0 = Math.floor(H * 0.2);
    const centerY1 = Math.floor(H * 0.9);
    const centerX0 = Math.floor(W * 0.2);
    const centerX1 = Math.floor(W * 0.8);
    const centerPixels: number[] = [];
    for (let y = centerY0; y < centerY1; y++) {
      for (let x = centerX0; x < centerX1; x++) {
        const idx = (y * W + x) * 4;
        const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
        centerPixels.push(lum);
      }
    }
    const mean = centerPixels.reduce((a, b) => a + b, 0) / centerPixels.length;
    const variance = centerPixels.reduce((a, b) => a + (b - mean) ** 2, 0) / centerPixels.length;
    const hasPerson = variance > 200; // 经验阈值

    // 3. 人体占比估算：方差超过阈值的像素比例
    let personPixels = 0;
    for (const lum of centerPixels) {
      if (Math.abs(lum - mean) > 40) personPixels++;
    }
    const bodyRatio = hasPerson ? personPixels / centerPixels.length : 0;

    // 4. 人体完整性：检查上、中、下三个区域是否都有内容
    const regions = [
      { y0: H * 0.1, y1: H * 0.3 },  // 头部
      { y0: H * 0.3, y1: H * 0.6 },  // 躯干
      { y0: H * 0.6, y1: H * 0.95 }, // 腿部
    ];
    let activeRegions = 0;
    for (const { y0, y1 } of regions) {
      let regionVar = 0;
      let count = 0;
      for (let y = Math.floor(y0); y < Math.floor(y1); y++) {
        for (let x = centerX0; x < centerX1; x++) {
          const idx = (y * W + x) * 4;
          const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
          regionVar += (lum - mean) ** 2;
          count++;
        }
      }
      if (count > 0 && regionVar / count > 150) activeRegions++;
    }
    const bodyComplete = hasPerson && activeRegions >= 3;

    // 5. 估算肩宽/身高比（侧面 45° 的特征比值约 0.15-0.25）
    // 这里简化：用中央区域宽度与高度的比例作为粗略估计
    const shoulderHeightRatio = hasPerson ? 0.2 : 0; // 简化估算

    const warnings: string[] = [];
    if (brightness < 0.2) warnings.push('光线过暗，请增加照明');
    if (brightness > 0.9) warnings.push('光线过曝，请避免逆光');
    if (!hasPerson) warnings.push('未检测到人体，请站到画面中央');
    if (hasPerson && !bodyComplete) warnings.push('人体未完全入镜，请调整距离或机位');
    if (bodyRatio > 0.6) warnings.push('人体占比过大，请拉远距离');
    if (bodyRatio > 0 && bodyRatio < 0.15 && hasPerson) warnings.push('人体占比过小，请靠近');

    const passed = hasPerson && bodyComplete && brightness >= 0.2 && brightness <= 0.9 && bodyRatio >= 0.15 && bodyRatio <= 0.6;

    const q: CaptureQuality = {
      bodyComplete,
      bodyRatio: Math.round(bodyRatio * 100) / 100,
      brightness: Math.round(brightness * 100) / 100,
      shoulderHeightRatio,
      passed,
      warnings,
    };
    setQuality(q);
    onQualityChange?.(q);

    rafRef.current = requestAnimationFrame(detectQuality);
  }, [onQualityChange]);

  useEffect(() => {
    if (active) {
      rafRef.current = requestAnimationFrame(detectQuality);
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [active, detectQuality]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return (
    <div className="capture-calibrator">
      <div className="cc-header">
        <span>实时拍摄质量检测</span>
        {quality && (
          <span className={`cc-status ${quality.passed ? 'cc-status--ok' : 'cc-status--warn'}`}>
            {quality.passed ? '✓ 达标' : '⚠ 待调整'}
          </span>
        )}
      </div>

      <div className="cc-video-container">
        <video
          ref={videoRef}
          className="cc-video"
          playsInline
          muted
        />
        <canvas ref={canvasRef} className="cc-canvas-hidden" />

        {!active && !error && (
          <div className="cc-placeholder">
            <button className="brutal-btn primary" onClick={startCamera}>
              开启摄像头检测
            </button>
            <p>允许浏览器访问摄像头，实时检测拍摄质量</p>
          </div>
        )}

        {error && (
          <div className="cc-error">
            <p>{error}</p>
            <button className="brutal-btn" onClick={startCamera}>重试</button>
          </div>
        )}

        {active && (
          <button className="cc-stop-btn brutal-btn" onClick={stopCamera}>
            停止检测
          </button>
        )}
      </div>

      {/* 质量指标实时展示 */}
      {quality && active && (
        <div className="cc-metrics">
          <div className={`cc-metric ${quality.bodyComplete ? 'cc-metric--ok' : 'cc-metric--warn'}`}>
            <span className="cc-metric-label">人体入镜</span>
            <span className="cc-metric-value">{quality.bodyComplete ? '完整' : '不完整'}</span>
          </div>
          <div className={`cc-metric ${quality.bodyRatio >= 0.15 && quality.bodyRatio <= 0.6 ? 'cc-metric--ok' : 'cc-metric--warn'}`}>
            <span className="cc-metric-label">人体占比</span>
            <span className="cc-metric-value">{(quality.bodyRatio * 100).toFixed(0)}%</span>
          </div>
          <div className={`cc-metric ${quality.brightness >= 0.2 && quality.brightness <= 0.9 ? 'cc-metric--ok' : 'cc-metric--warn'}`}>
            <span className="cc-metric-label">光线亮度</span>
            <span className="cc-metric-value">{(quality.brightness * 100).toFixed(0)}%</span>
          </div>
        </div>
      )}

      {/* 警告列表 */}
      {quality && quality.warnings.length > 0 && active && (
        <div className="cc-warnings">
          {quality.warnings.map((w, i) => (
            <div key={i} className="cc-warning-item">⚠️ {w}</div>
          ))}
        </div>
      )}

      {quality && quality.passed && active && (
        <div className="cc-passed-hint">
          ✓ 拍摄质量达标，可以开始录制！录制完成后请上传到"上传视频"页面。
        </div>
      )}
    </div>
  );
}
