/**
 * 内存视频存储
 *
 * 上传的视频 File 对象无法序列化到 sessionStorage（File/Blob 不可 JSON 序列化），
 * 因此用模块级内存引用保存原始视频 File，供 SessionWorkspace 在同一 SPA 会话中回放。
 *
 * 注意：页面刷新后内存丢失，此时 SessionWorkspace 会回退到无视频模式（仅骨架示意）。
 */
let storedVideoFile: File | null = null;
let storedVideoUrl: string | null = null;

/** 保存上传的视频文件，返回可在 <video src> 中使用的 Object URL */
export function storeVideoFile(file: File): string {
  // 释放上一个 URL
  if (storedVideoUrl) {
    URL.revokeObjectURL(storedVideoUrl);
  }
  storedVideoFile = file;
  storedVideoUrl = URL.createObjectURL(file);
  return storedVideoUrl;
}

/** 获取已存储的视频 URL（Object URL），若无则返回 null */
export function getStoredVideoUrl(): string | null {
  return storedVideoUrl;
}

/** 获取已存储的视频文件，若无则返回 null */
export function getStoredVideoFile(): File | null {
  return storedVideoFile;
}

/** 清理视频存储（释放 Object URL） */
export function clearVideoStore(): void {
  if (storedVideoUrl) {
    URL.revokeObjectURL(storedVideoUrl);
  }
  storedVideoFile = null;
  storedVideoUrl = null;
}
