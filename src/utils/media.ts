/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MAX_VIDEO_DURATION_SECONDS = 300; // 5 minutes
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB for fast reliable Firebase upload

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatCompactNumber(num: number): string {
  if (!num || num < 0) return '0';
  if (num < 1000) return String(num);
  if (num < 1_000_000) {
    const val = num / 1000;
    return val >= 100 ? `${Math.floor(val)}K` : `${val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  const val = num / 1_000_000;
  return val >= 100 ? `${Math.floor(val)}M` : `${val.toFixed(1).replace(/\.0$/, '')}M`;
}

export function formatViews(views: number): string {
  if (views === 1) return '1 view';
  return `${formatCompactNumber(views)} views`;
}

export function formatTimeAgo(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins === 1 ? '1 minute ago' : `${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? '1 day ago' : `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

export function generateAvatarDataUrl(name: string, seedColor?: string): string {
  const colors = ['#CC0000', '#065FD4', '#0F7B6C', '#6A1B9A', '#D84315', '#2E7D32', '#283593'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const bg = seedColor || colors[Math.abs(hash) % colors.length];
  const letter = (name.trim().charAt(0) || 'N').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="56" font-weight="700">${letter}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface ExtractedVideoInfo {
  durationSeconds: number;
  durationLabel: string;
  width: number;
  height: number;
  isShort: boolean;
  autoThumbnailDataUrl: string;
}

function drawVideoFrameToDataUrl(video: HTMLVideoElement): string {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const cw = Math.max(1, Math.round(vw * scale));
  const ch = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, cw, ch);
  return canvas.toDataURL('image/jpeg', 0.78);
}

function isFrameMostlyBlack(video: HTMLVideoElement): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 18;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(video, 0, 0, 32, 18);
    const data = ctx.getImageData(0, 0, 32, 18).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += data[i] + data[i + 1] + data[i + 2];
    }
    const avg = sum / (32 * 18 * 3);
    return avg < 4;
  } catch {
    return false;
  }
}

export async function extractVideoMetadataAndThumbnail(file: File): Promise<ExtractedVideoInfo> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.src = objectUrl;

    let finished = false;
    const cleanup = () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    };

    const fail = (message: string) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error(message));
    };

    const complete = (thumb: string) => {
      if (finished) return;
      finished = true;
      const durationSeconds = Number.isFinite(video.duration) ? video.duration : 0;
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      const isShort = height > width && durationSeconds <= 60;
      cleanup();
      resolve({
        durationSeconds,
        durationLabel: formatDuration(durationSeconds),
        width,
        height,
        isShort,
        autoThumbnailDataUrl: thumb,
      });
    };

    const timeoutId = window.setTimeout(() => {
      if (!finished) {
        const fallbackThumb = drawVideoFrameToDataUrl(video);
        complete(fallbackThumb);
      }
    }, 10000);

    video.onerror = () => {
      window.clearTimeout(timeoutId);
      fail('Unable to read this video file. Please choose an MP4, WebM, or MOV video.');
    };

    video.onloadedmetadata = async () => {
      const duration = video.duration;
      if (Number.isFinite(duration) && duration > MAX_VIDEO_DURATION_SECONDS) {
        window.clearTimeout(timeoutId);
        fail(`Videos must be 5 minutes or shorter. Selected video is ${formatDuration(duration)}.`);
        return;
      }

      // Play briefly (~1 second max or seek to 1s) so mobile browsers decode a real frame
      const targetTime = Number.isFinite(duration) && duration > 1.2
        ? 1.0
        : Number.isFinite(duration) && duration > 0.2
          ? Math.min(0.5, duration * 0.5)
          : 0.05;

      try {
        await video.play();
      } catch {
        // Autoplay might be blocked; seeking still works
      }

      const captureAt = () => {
        const attemptDraw = () => {
          const thumb = drawVideoFrameToDataUrl(video);
          if (thumb && !isFrameMostlyBlack(video)) {
            window.clearTimeout(timeoutId);
            complete(thumb);
            return true;
          }
          return false;
        };

        if (attemptDraw()) return;

        // If 1s frame happened to be black, try 1.8s or 0.3s
        const altTime = targetTime === 1.0 && duration > 2.2 ? 2.0 : 0.25;
        video.onseeked = () => {
          window.clearTimeout(timeoutId);
          complete(drawVideoFrameToDataUrl(video));
        };
        video.currentTime = altTime;
      };

      video.onseeked = () => {
        window.setTimeout(captureAt, 120);
      };
      video.currentTime = targetTime;
    };
  });
}

export async function compressImageToDataUrl(file: File, maxWidth = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const QUALITY_TIERS = [2160, 1440, 1080, 720, 480, 360, 240, 144] as const;

export function getNativeQualityTier(width?: number, height?: number): number {
  const w = width || 1280;
  const h = height || 720;
  const shortSide = Math.min(w, h);
  if (shortSide >= 1900) return 2160;
  if (shortSide >= 1300) return 1440;
  if (shortSide >= 980) return 1080;
  if (shortSide >= 660) return 720;
  if (shortSide >= 430) return 480;
  if (shortSide >= 310) return 360;
  if (shortSide >= 200) return 240;
  return 144;
}

export function getAvailableQualityTiers(width?: number, height?: number): number[] {
  const maxTier = getNativeQualityTier(width, height);
  const tiers = QUALITY_TIERS.filter((t) => t <= maxTier && (maxTier <= 144 || t >= 240));
  return tiers.length > 0 ? tiers : [maxTier];
}

export function formatQualityLabel(tier: number): string {
  if (tier >= 2160) return '2160p 4K';
  if (tier >= 1440) return '1440p HD';
  if (tier >= 1080) return '1080p HD';
  if (tier >= 720) return '720p HD';
  return `${tier}p`;
}

/**
 * Picks a natural mid-roll ad timestamp based on video duration:
 * - For videos >= 68s: never earlier than 60s (1:00), varying across 1:00, 1:30, 1:50, 2:00 depending on length.
 * - For shorter clips (< 68s): right at the midpoint (~50%) so every video still gets a mid-roll ad.
 */
export function computeMidrollSecond(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 2) {
    return 1;
  }
  if (durationSeconds < 68) {
    return Math.max(2, Math.min(durationSeconds - 2, Math.round(durationSeconds * 0.5)));
  }
  if (durationSeconds < 120) {
    const maxAllowed = Math.max(60, Math.floor(durationSeconds - 8));
    const candidates = [60, 75, 90].filter((t) => t <= maxAllowed);
    return candidates[Math.floor(Math.random() * candidates.length)] ?? 60;
  }

  const maxAllowed = Math.floor(durationSeconds - 12);
  const anchors = [60, 90, 110, 120].filter((t) => t <= maxAllowed);
  if (anchors.length === 0) return 60;
  return anchors[Math.floor(Math.random() * anchors.length)];
}


