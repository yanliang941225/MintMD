/** Pure canvas image operations — kept UI-free so they are unit-testable. */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StrokePoint {
  x: number;
  y: number;
}

export interface BrushOptions {
  color: string;
  width: number;
  /** Softness 0–1 (0 = hard edge). */
  opacity: number;
}

/** Rotate a canvas 90° clockwise (`dir=1`) or counter-clockwise (`dir=-1`). */
export function rotate90(src: HTMLCanvasElement, dir: 1 | -1): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.height;
  out.height = src.width;
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((dir * Math.PI) / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return out;
}

/** Flip horizontally (`axis="h"`) or vertically (`axis="v"`). */
export function flip(src: HTMLCanvasElement, axis: "h" | "v"): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.translate(axis === "h" ? out.width : 0, axis === "v" ? out.height : 0);
  ctx.scale(axis === "h" ? -1 : 1, axis === "v" ? -1 : 1);
  ctx.drawImage(src, 0, 0);
  return out;
}

/** Crop to `rect` (clamped to canvas bounds). Returns a new canvas. */
export function crop(src: HTMLCanvasElement, rect: Rect): HTMLCanvasElement {
  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  const w = Math.min(Math.round(rect.w), src.width - x);
  const h = Math.min(Math.round(rect.h), src.height - y);
  const out = document.createElement("canvas");
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  const ctx = out.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(src, x, y, w, h, 0, 0, w, h);
  return out;
}

/** Draw a freehand stroke through `points` onto the canvas (mutates it). */
export function drawStroke(
  canvas: HTMLCanvasElement,
  points: StrokePoint[],
  brush: BrushOptions,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx || points.length === 0) return;
  ctx.save();
  ctx.globalAlpha = brush.opacity;
  ctx.strokeStyle = brush.color;
  ctx.fillStyle = brush.color;
  ctx.lineWidth = brush.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, brush.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

/** Eraser: punch transparency (or white) along the stroke. */
export function eraseStroke(
  canvas: HTMLCanvasElement,
  points: StrokePoint[],
  width: number,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx || points.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.strokeStyle = "rgba(0,0,0,1)";
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  if (points.length === 1) {
    ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,1)";
    ctx.fill();
  } else {
    ctx.stroke();
  }
  ctx.restore();
}

export interface AdjustOptions {
  /** -1..1, default 0 */
  brightness?: number;
  /** -1..1, default 0 */
  contrast?: number;
}

/** Apply brightness / contrast via pixel math (mutates canvas). */
export function adjust(src: HTMLCanvasElement, opts: AdjustOptions): void {
  const ctx = src.getContext("2d");
  if (!ctx) return;
  const { brightness = 0, contrast = 0 } = opts;
  const img = ctx.getImageData(0, 0, src.width, src.height);
  const d = img.data;
  const b = brightness * 255;
  const c = contrast * 255;
  const factor = (259 * (c + 255)) / (255 * (259 - c));
  for (let i = 0; i < d.length; i += 4) {
    d[i] = clamp(factor * (d[i] - 128) + 128 + b);
    d[i + 1] = clamp(factor * (d[i + 1] - 128) + 128 + b);
    d[i + 2] = clamp(factor * (d[i + 2] - 128) + 128 + b);
  }
  ctx.putImageData(img, 0, 0);
}

function clamp(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Normalize a crop rect so w/h are positive and inside bounds. */
export function normalizeRect(rect: Rect): Rect {
  let { x, y, w, h } = rect;
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** Convert canvas to PNG bytes (lossless). */
export async function canvasToPngBytes(
  canvas: HTMLCanvasElement,
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("canvas 导出失败");
  return new Uint8Array(await blob.arrayBuffer());
}

export type CompressFormat = "image/jpeg" | "image/webp" | "image/png";

export interface CompressOptions {
  /** 0.1–1.0 — only affects lossy formats (jpeg/webp). */
  quality: number;
  format: CompressFormat;
}

export interface CompressResult {
  bytes: Uint8Array;
  format: CompressFormat;
  /** Output size in bytes. */
  size: number;
}

/** Encode the canvas with the given format/quality (used for compression). */
export async function compressCanvas(
  canvas: HTMLCanvasElement,
  opts: CompressOptions,
): Promise<CompressResult> {
  const quality = Math.min(1, Math.max(0.1, opts.quality));
  const format = opts.format;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, format, format === "image/png" ? undefined : quality),
  );
  if (!blob) throw new Error("图片编码失败");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { bytes, format, size: bytes.length };
}

/**
 * Rough output size estimate so the UI can preview before saving.
 * Always monotonically increasing in quality and never above the input,
 * since the point of compression is to get smaller than the source.
 */
export function estimateCompressedSize(
  rawBytes: number,
  format: CompressFormat,
  quality: number,
): number {
  if (format === "image/png") return rawBytes;
  const q = Math.min(1, Math.max(0.1, quality));
  // Empirical ratios vs PNG input; capped at 0.95 so we never claim growth.
  const factor =
    format === "image/webp"
      ? Math.min(0.95, 0.18 + q * 0.55)
      : Math.min(0.95, 0.25 + q * 0.65);
  return Math.round(rawBytes * factor);
}

/** Human-readable byte size, shared with the editor UI. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Load an image (URL / data URL) into a canvas. */
export async function loadImageToCanvas(src: string): Promise<HTMLCanvasElement> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建画布");
  ctx.drawImage(img, 0, 0);
  return canvas;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = src;
  });
}
