import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { Icon } from "../ui/Icon";
import {
  adjust,
  canvasToPngBytes,
  compressCanvas,
  estimateCompressedSize,
  formatBytes,
  type CompressFormat,
  crop as cropOp,
  drawStroke,
  eraseStroke,
  flip as flipOp,
  loadImageToCanvas,
  normalizeRect,
  rotate90,
  type Rect,
  type StrokePoint,
} from "../lib/image-edit";

type Tool = "move" | "crop" | "draw" | "erase";

export interface ImageEditorSource {
  /** Loadable URL (display URL or data URL). */
  src: string;
  /** Portable markdown ref, if any. */
  ref?: string | null;
  /** Absolute path on disk, if known. */
  filePath?: string | null;
}

export interface ImageEditorProps {
  source: ImageEditorSource | null;
  onClose: () => void;
  /** Return edited PNG bytes + where to store them. */
  onSave: (bytes: Uint8Array, source: ImageEditorSource) => Promise<void>;
}

interface HistoryEntry {
  canvas: HTMLCanvasElement;
}

export function ImageEditor({ source, onClose, onSave }: ImageEditorProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("crop");
  const [color, setColor] = useState("#ef4444");
  const [brushSize, setBrushSize] = useState(12);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [quality, setQuality] = useState(0.82);
  const [format, setFormat] = useState<CompressFormat>("image/jpeg");
  const [rawSize, setRawSize] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const baseCanvas = useRef<HTMLCanvasElement | null>(null);
  const history = useRef<HistoryEntry[]>([]);
  const future = useRef<HistoryEntry[]>([]);
  const drawing = useRef<{ points: StrokePoint[]; erase: boolean } | null>(null);
  const cropping = useRef<{ startX: number; startY: number; rect: Rect } | null>(
    null,
  );
  const [, bump] = useState(0);

  /* ---------- load ---------- */
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    (async () => {
      try {
        setError(null);
        const canvas = await loadImageToCanvas(source.src);
        if (cancelled) return;
        baseCanvas.current = canvas;
        history.current = [{ canvas: clone(canvas) }];
        future.current = [];
        renderToScreen();
        void canvasToPngBytes(canvas).then((b) => setRawSize(b.length));
      } catch (e) {
        setError(String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.src]);

  const current = (): HTMLCanvasElement | null => {
    const last = history.current[history.current.length - 1];
    return last ? last.canvas : baseCanvas.current;
  };

  const clone = (c: HTMLCanvasElement): HTMLCanvasElement => {
    const out = document.createElement("canvas");
    out.width = c.width;
    out.height = c.height;
    out.getContext("2d")?.drawImage(c, 0, 0);
    return out;
  };

  const pushHistory = (canvas: HTMLCanvasElement) => {
    history.current.push({ canvas: clone(canvas) });
    if (history.current.length > 30) history.current.shift();
    future.current = [];
    bump((n) => n + 1);
    renderToScreen();
  };

  const renderToScreen = () => {
    const src = current();
    const view = canvasRef.current;
    if (!src || !view) return;
    const maxW = wrapRef.current?.clientWidth ?? 640;
    const maxH = 420;
    const scale = Math.min(maxW / src.width, maxH / src.height, 1);
    view.width = Math.round(src.width * scale);
    view.height = Math.round(src.height * scale);
    const ctx = view.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.drawImage(src, 0, 0, view.width, view.height);
    const ov = overlayRef.current;
    if (ov) {
      ov.width = view.width;
      ov.height = view.height;
    }
  };

  useEffect(() => {
    renderToScreen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.current.length, tool]);

  /* ---------- geometry helpers ---------- */
  const eventToCanvas = (e: React.MouseEvent): StrokePoint => {
    const view = canvasRef.current;
    const src = current();
    if (!view || !src) return { x: 0, y: 0 };
    const rect = view.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * src.width,
      y: ((e.clientY - rect.top) / rect.height) * src.height,
    };
  };

  /* ---------- pointer interactions ---------- */
  const onPointerDown = (e: React.MouseEvent) => {
    const p = eventToCanvas(e);
    if (tool === "draw" || tool === "erase") {
      drawing.current = { points: [p], erase: tool === "erase" };
    } else if (tool === "crop") {
      cropping.current = {
        startX: p.x,
        startY: p.y,
        rect: { x: p.x, y: p.y, w: 0, h: 0 },
      };
    }
  };

  const onPointerMove = (e: React.MouseEvent) => {
    const p = eventToCanvas(e);
    if (drawing.current) {
      drawing.current.points.push(p);
      paintPreview();
    } else if (cropping.current) {
      cropping.current.rect = normalizeRect({
        x: cropping.current.startX,
        y: cropping.current.startY,
        w: p.x - cropping.current.startX,
        h: p.y - cropping.current.startY,
      });
      paintCropPreview();
    }
  };

  const onPointerUp = () => {
    if (drawing.current && current()) {
      const src = clone(current()!);
      if (drawing.current.erase) {
        eraseStroke(src, drawing.current.points, brushSize);
      } else {
        drawStroke(src, drawing.current.points, { color, width: brushSize, opacity: 1 });
      }
      pushHistory(src);
    }
    drawing.current = null;
    if (cropping.current) {
      // crop preview stays until 用户点「应用裁剪」
      bump((n) => n + 1);
    }
  };

  const paintPreview = () => {
    // live preview: redraw base + pending stroke on the overlay
    const view = canvasRef.current;
    const ov = overlayRef.current;
    const src = current();
    if (!view || !ov || !src) return;
    const ctx = ov.getContext("2d");
    if (!ctx) return;
    const scale = view.width / src.width;
    ctx.clearRect(0, 0, ov.width, ov.height);
    ctx.save();
    ctx.scale(scale, scale);
    if (drawing.current) {
      if (drawing.current.erase) {
        // preview eraser as grey stroke
        drawStroke(ov, drawing.current.points, {
          color: "rgba(120,120,120,0.45)",
          width: brushSize,
          opacity: 1,
        });
      } else {
        drawStroke(ov, drawing.current.points, { color, width: brushSize, opacity: 1 });
      }
    }
    ctx.restore();
  };

  const paintCropPreview = () => {
    const view = canvasRef.current;
    const ov = overlayRef.current;
    const src = current();
    if (!view || !ov || !src || !cropping.current) return;
    const ctx = ov.getContext("2d");
    if (!ctx) return;
    const scale = view.width / src.width;
    ctx.clearRect(0, 0, ov.width, ov.height);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, ov.width, ov.height);
    const r = cropping.current.rect;
    ctx.clearRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale);
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale);
    // thirds
    ctx.strokeStyle = "rgba(16,185,129,0.45)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      const x = (r.x + (r.w * i) / 3) * scale;
      const y = (r.y + (r.h * i) / 3) * scale;
      ctx.beginPath();
      ctx.moveTo(x, r.y * scale);
      ctx.lineTo(x, (r.y + r.h) * scale);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r.x * scale, y);
      ctx.lineTo((r.x + r.w) * scale, y);
      ctx.stroke();
    }
  };

  /* ---------- ops ---------- */
  const applyCrop = () => {
    const src = current();
    const r = cropping.current?.rect;
    if (!src || !r || r.w < 2 || r.h < 2) return;
    pushHistory(cropOp(src, r));
    cropping.current = null;
  };

  const doRotate = (dir: 1 | -1) => {
    const src = current();
    if (!src) return;
    pushHistory(rotate90(src, dir));
    cropping.current = null;
  };

  const doFlip = (axis: "h" | "v") => {
    const src = current();
    if (!src) return;
    pushHistory(flipOp(src, axis));
  };

  const undo = () => {
    if (history.current.length <= 1) return;
    const entry = history.current.pop();
    if (entry) future.current.push(entry);
    cropping.current = null;
    renderToScreen();
    bump((n) => n + 1);
  };

  const redo = () => {
    const entry = future.current.pop();
    if (entry) {
      history.current.push(entry);
      renderToScreen();
      bump((n) => n + 1);
    }
  };

  const applyAdjust = (b: number, c: number) => {
    const src = current();
    if (!src) return;
    const next = clone(src);
    adjust(next, { brightness: b, contrast: c });
    pushHistory(next);
  };

  const reset = () => {
    if (!baseCanvas.current) return;
    history.current = [{ canvas: clone(baseCanvas.current) }];
    future.current = [];
    cropping.current = null;
    setBrightness(0);
    setContrast(0);
    renderToScreen();
    bump((n) => n + 1);
  };

  const save = async () => {
    const src = current();
    if (!src || !source) return;
    setSaving(true);
    setError(null);
    try {
      const bytes =
        format === "image/png"
          ? await canvasToPngBytes(src)
          : (await compressCanvas(src, { quality, format })).bytes;
      await onSave(bytes, source);
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!source) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal image-editor"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{t("imgEditor.title")}</h2>
          <button type="button" className="icon-btn" title={t("common.close")} aria-label={t("common.close")} onClick={onClose}>
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="ie-toolbar">
          <button
            type="button"
            className={`tb-btn${tool === "crop" ? " is-active" : ""}`}
            onClick={() => setTool("crop")}
            title={t("imgEditor.cropTip")}
            aria-label={t("imgEditor.crop")}
          >
            <Icon name="crop" size={16} />
            <span className="tb-label">{t("imgEditor.crop")}</span>
          </button>
          <button
            type="button"
            className={`tb-btn${tool === "draw" ? " is-active" : ""}`}
            onClick={() => setTool("draw")}
            title={t("imgEditor.drawTip")}
            aria-label={t("imgEditor.draw")}
          >
            <Icon name="draw" size={16} />
            <span className="tb-label">{t("imgEditor.draw")}</span>
          </button>
          <button
            type="button"
            className={`tb-btn${tool === "erase" ? " is-active" : ""}`}
            onClick={() => setTool("erase")}
            title={t("imgEditor.eraseTip")}
            aria-label={t("imgEditor.erase")}
          >
            <Icon name="eraser" size={16} />
            <span className="tb-label">{t("imgEditor.erase")}</span>
          </button>
          <span className="tb-sep" />
          <button type="button" className="tb-btn" onClick={() => doRotate(-1)} title={t("imgEditor.rotateLeft")} aria-label={t("imgEditor.rotateLeft")}>
            <Icon name="rotateLeft" size={16} />
            <span className="tb-label">{t("imgEditor.rotateLeftShort")}</span>
          </button>
          <button type="button" className="tb-btn" onClick={() => doRotate(1)} title={t("imgEditor.rotateRight")} aria-label={t("imgEditor.rotateRight")}>
            <Icon name="rotateRight" size={16} />
            <span className="tb-label">{t("imgEditor.rotateRightShort")}</span>
          </button>
          <button type="button" className="tb-btn" onClick={() => doFlip("h")} title={t("imgEditor.flipH")} aria-label={t("imgEditor.flipH")}>
            <Icon name="flipH" size={16} />
            <span className="tb-label">{t("imgEditor.flipHShort")}</span>
          </button>
          <button type="button" className="tb-btn" onClick={() => doFlip("v")} title={t("imgEditor.flipV")} aria-label={t("imgEditor.flipV")}>
            <Icon name="flipV" size={16} />
            <span className="tb-label">{t("imgEditor.flipVShort")}</span>
          </button>
          <span className="tb-sep" />
          {tool === "crop" && (
            <button type="button" className="primary-btn ie-apply" onClick={applyCrop}>
              {t("imgEditor.applyCrop")}
            </button>
          )}
          {(tool === "draw" || tool === "erase") && (
            <>
              {tool === "draw" && (
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  title={t("imgEditor.color")}
                />
              )}
              <label className="ie-slider">
                {t("imgEditor.brushSize")}
                <input
                  type="range"
                  min={2}
                  max={48}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                />
              </label>
            </>
          )}
          <div className="ie-spacer" />
          <label className="ie-slider">
            {t("imgEditor.brightness")}
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={brightness}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBrightness(v);
              }}
              onMouseUp={() => applyAdjust(brightness, contrast)}
            />
          </label>
          <label className="ie-slider">
            {t("imgEditor.contrast")}
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
              onMouseUp={() => applyAdjust(brightness, contrast)}
            />
          </label>
          <span className="tb-sep" />
          <label className="ie-slider" title={t("imgEditor.compress")}>
            {t("imgEditor.compress")}
            <select
              className="ie-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as CompressFormat)}
            >
              <option value="image/jpeg">JPEG</option>
              <option value="image/webp">WebP</option>
              <option value="image/png">PNG</option>
            </select>
            {format !== "image/png" && (
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.02}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
              />
            )}
          </label>
          <span className="ie-size-preview">
            {rawSize > 0
              ? `${formatBytes(rawSize)} → ${formatBytes(
                  estimateCompressedSize(rawSize, format, quality),
                )}`
              : t("imgEditor.sizeEstimate")}
          </span>
          <span className="tb-sep" />
          <button type="button" className="tb-btn" onClick={undo} disabled={history.current.length <= 1} title={t("imgEditor.undo", { shortcut: "⌘Z" })} aria-label={t("imgEditor.undo", { shortcut: "" }).trim()}>
            <Icon name="undo" size={16} />
          </button>
          <button type="button" className="tb-btn" onClick={redo} disabled={future.current.length === 0} title={t("imgEditor.redo", { shortcut: "⌘⇧Z" })} aria-label={t("imgEditor.redo", { shortcut: "" }).trim()}>
            <Icon name="redo" size={16} />
          </button>
          <button type="button" className="tb-btn" onClick={reset} title={t("imgEditor.resetHint")} aria-label={t("imgEditor.reset")}>
            <Icon name="refresh" size={16} />
            <span className="tb-label">{t("imgEditor.reset")}</span>
          </button>
        </div>

        <div className="ie-stage" ref={wrapRef}>
          <div className="ie-canvas-wrap">
            <canvas ref={canvasRef} className="ie-canvas" />
            <canvas
              ref={overlayRef}
              className="ie-overlay"
              onMouseDown={onPointerDown}
              onMouseMove={onPointerMove}
              onMouseUp={onPointerUp}
              onMouseLeave={onPointerUp}
            />
          </div>
        </div>

        {error && <div className="diagram-error" style={{ display: "block" }}>{error}</div>}

        <div className="ie-footer">
          <span className="about-text">
            {tool === "crop"
              ? t("imgEditor.hintCrop")
              : tool === "draw"
                ? t("imgEditor.hintDraw")
                : tool === "erase"
                  ? t("imgEditor.hintErase")
                  : t("imgEditor.hintIdle")}
          </span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("imgEditor.cancel")}
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? t("imgEditor.saving") : t("imgEditor.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
