import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";
import { useUi } from "../stores/ui";
import { htmlToMarkdown, clipToNote } from "../lib/html-to-md";
import { saveImageBytes } from "../lib/image-store";
import { isTauri } from "../lib/tauri";

interface ClipPayload {
  html: string;
  images: { url: string; dataUrl: string }[];
  title: string;
  url: string;
}

async function invokeClip<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

async function captureSelection(): Promise<ClipPayload> {
  const raw = await invokeClip<string>("clip_capture");
  return JSON.parse(raw) as ClipPayload;
}

export interface WebClipperProps {
  open: boolean;
  onClose: () => void;
  onInsert: (markdown: string) => void;
}

/**
 * Control panel for the external clipper window:
 * open URL → select in the real browser (login/redirects work) →
 * capture selection (images downloaded inside the page, cookie-aware) →
 * insert Markdown with local image refs.
 */
export function WebClipper({ open, onClose, onInsert }: WebClipperProps) {
  const { t } = useI18n();
  const showToast = useUi((s) => s.showToast);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClipPayload | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const stageRef = useRef<HTMLDivElement>(null);
  const loadTimer = useRef<number>(0);

  // Embedded webview page-load feedback (blank preview = visible status).
  useEffect(() => {
    if (!open || !isTauri()) return;
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<string>("mintmd://clipper-load", (e) => {
          setLoadState(e.payload === "ready" ? "ready" : "loading");
        });
      } catch {
        /* browser dev */
      }
    })();
    return () => unlisten?.();
  }, [open]);

  /** Report the preview area rect so the embedded webview fills it. */
  const syncBounds = useCallback(() => {
    const el = stageRef.current;
    if (!el || !isTauri()) return;
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    void invokeClip("clip_embed_bounds", {
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
    }).catch(() => undefined);
  }, []);

  // keep the embedded webview glued to the preview area
  useEffect(() => {
    if (!open) return;
    syncBounds();
    const el = stageRef.current;
    const ro = new ResizeObserver(() => syncBounds());
    if (el) ro.observe(el);
    // Debounce resize: the macOS fullscreen animation fires resize
    // repeatedly — syncing mid-animation measures a transient rect and
    // leaves the child webview mispositioned.
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(syncBounds, 100);
    };
    window.addEventListener("resize", onResize);
    // Conditional rows (error banner, load badge) shift the stage without a
    // resize — re-assert on an interval so the native webview can never
    // drift up over the URL bar or outside the modal.
    const iv = window.setInterval(syncBounds, 400);
    return () => {
      ro.disconnect();
      window.clearInterval(iv);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, [open, syncBounds]);

  // Re-align the embedded webview after the target page finishes loading.
  useEffect(() => {
    if (open && loadState === "ready") {
      syncBounds();
      window.setTimeout(syncBounds, 150);
    }
  }, [open, loadState, syncBounds]);

  useEffect(() => {
    if (!open) window.clearTimeout(loadTimer.current);
    if (isTauri()) {
      if (!open) {
        void invokeClip("clip_embed_close").catch(() => undefined);
      }
      // Unmount (HMR reload, app teardown) must never orphan the native
      // child webview — a leftover strip keeps floating over the main UI
      // with its injected toolbar.
      return () => {
        void invokeClip("clip_embed_close").catch(() => undefined);
      };
    }
    return undefined;
  }, [open]);

  const openWindow = async () => {
    const u = url.trim();
    if (!u) return;
    // normalize the scheme so "Https://…" becomes "https://…"
    const normalized = /^https?:\/\//i.test(u)
      ? u.replace(/^https?:\/\//i, (m) => m.toLowerCase())
      : `https://${u}`;
    setError(null);
    if (!isTauri()) {
      setError("网页剪藏需要桌面端（Tauri）环境");
      return;
    }
    try {
      const el = stageRef.current;
      const r = el?.getBoundingClientRect();
      await invokeClip("clip_embed", {
        url: normalized,
        x: r?.x ?? 80,
        y: r?.y ?? 120,
        w: r?.width ?? 900,
        h: r?.height ?? 520,
      });
      setUrl(normalized);
      setBusy(true);
      setLoadState("loading");
      window.clearTimeout(loadTimer.current);
      // No Finished event within 10s ⇒ navigation was blocked or failed.
      loadTimer.current = window.setTimeout(
        () => setLoadState((s) => (s === "loading" ? "failed" : s)),
        10_000,
      );
      window.setTimeout(() => setBusy(false), 600);
      // Re-sync a burst of times as layout settles — the first rect can be
      // measured mid-render, and a missed sync lets the native webview sit
      // on top of the URL bar.
      for (const ms of [80, 250, 600, 1000]) {
        window.setTimeout(syncBounds, ms);
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const collect = useCallback(async (): Promise<ClipPayload | null> => {
    setBusy(true);
    setError(null);
    try {
      const payload = await captureSelection();
      if (!payload || !payload.html) {
        setError("没有选中任何内容——请在预览区中点击/框选");
        return null;
      }
      // Save downloaded images to local assets and rewrite to relative refs
      let html = payload.html;
      for (const img of payload.images ?? []) {
        if (!img.dataUrl) continue;
        try {
          const res = await fetch(img.dataUrl);
          const blob = await res.blob();
          const file = new File(
            [blob],
            `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`,
            { type: blob.type || "image/png" },
          );
          const stored = await saveImageBytes(new Uint8Array(await file.arrayBuffer()), {
            filePath: null,
            ref: null,
          });
          if (stored?.ref) {
            html = html.split(img.url).join(stored.ref);
          }
        } catch {
          /* keep remote ref as fallback */
        }
      }
      const next = { ...payload, html };
      setResult(next);
      return next;
    } catch (e) {
      setError(String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const buildNote = useCallback((payload: ClipPayload) => {
    return clipToNote({
      title: payload.title || "网页剪藏",
      url: payload.url,
      markdown: htmlToMarkdown(payload.html),
    });
  }, []);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal web-clipper" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Icon name="webClip" size={16} /> {t("clip.title")}
          </h2>
          <button
            type="button"
            className="icon-btn"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <Icon name="close" size={15} />
          </button>
        </div>

        <div className="clip-bar">
          <input
            className="find-input"
            placeholder={t("clip.urlPlaceholder")}
            value={url}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setUrl(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void openWindow();
            }}
          />
          <button
            type="button"
            className="primary-btn"
            disabled={busy}
            onClick={() => void openWindow()}
          >
            {t("clip.load")}
          </button>
          <button
            type="button"
            className="ghost-btn"
            disabled={busy}
            onClick={() => void collect()}
          >
            {busy ? t("clip.capturing") : t("clip.capture")}
          </button>
          <button
            type="button"
            className={`ghost-btn${fullscreen ? " is-on" : ""}`}
            onClick={() => {
              void invokeClip("clip_fullscreen", { enable: !fullscreen }).catch(
                (e) => console.error("clip fullscreen failed", e),
              );
              setFullscreen(!fullscreen);
              // Sync early and again after the macOS fullscreen animation
              // (~1s) settles — the child webview has no auto-resize.
              window.setTimeout(syncBounds, 250);
              window.setTimeout(syncBounds, 1200);
            }}
          >
            <Icon name="target" size={13} />
            {fullscreen ? t("whiteboard.exitFullscreen") : t("whiteboard.fullscreen")}
          </button>
          {loadState !== "idle" && (
            <span
              className={`clip-load-state is-${loadState}`}
              title={t(
                loadState === "ready"
                  ? "clip.loaded"
                  : loadState === "failed"
                    ? "clip.loadFailed"
                    : "clip.loading",
              )}
            >
              {loadState === "ready"
                ? t("clip.loaded")
                : loadState === "failed"
                  ? t("clip.loadFailed")
                  : t("clip.loading")}
            </span>
          )}
        </div>

        {error && (
          <div className="diagram-error" style={{ display: "block" }}>
            {error}
          </div>
        )}

        {/* Hint lives OUTSIDE the stage: the native clip webview overlays the
            whole stage, so anything rendered there is invisible once loaded. */}
        <div className="clip-hint">{t("clip.hint2")}</div>

        <div className="clip-body">
          <div className="clip-stage" ref={stageRef} style={{ flex: 1, position: "relative" }}>
            {result ? (
              <pre className="clip-md-preview">{buildNote(result).slice(0, 4000)}</pre>
            ) : (
              <div className="panel-empty">{t("clip.previewEmpty")}</div>
            )}
          </div>
        </div>

        <div className="ie-footer">
          <span className="about-text">
            {result
              ? `${result.title} · ${result.images?.length ?? 0} ${t("clip.imagesSaved")}`
              : t("clip.footNote2")}
          </span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={busy || (!result && loadState !== "ready")}
              onClick={async () => {
                const res = result ?? (await collect());
                if (!res) return;
                onInsert(buildNote(res));
                showToast(t("toast.clipInserted", { count: 1 }));
                onClose();
              }}
            >
              {t("clip.confirmInsert")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
