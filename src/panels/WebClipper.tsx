import { useCallback, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { clipToNote, htmlToMarkdown } from "../lib/html-to-md";
import { useUi } from "../stores/ui";
import { Icon } from "../ui/Icon";

const SELECTION_CSS = `
  .mint-clip-select {
    outline: 2px solid #10b981 !important;
    outline-offset: 2px;
    background: rgb(16 185 129 / 0.12) !important;
    cursor: pointer;
    transition: outline-color 80ms ease;
  }
  .mint-clip-hover {
    outline: 1.5px dashed rgb(16 185 129 / 0.65) !important;
    outline-offset: 2px;
    cursor: pointer;
  }
  .mint-clip-rect {
    position: fixed;
    border: 1.5px solid #10b981;
    background: rgb(16 185 129 / 0.14);
    z-index: 2147483647;
    pointer-events: none;
    border-radius: 2px;
  }
  body { margin: 16px auto; max-width: 820px; font: 15px/1.7 -apple-system, "PingFang SC", sans-serif; color: #1c1917; }
  img { max-width: 100%; height: auto; }
  pre { background: #f5f5f4; padding: 12px; border-radius: 8px; overflow: auto; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #e7e5e4; padding: 6px 10px; }
`;

const BLOCK_SELECTOR =
  "h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,figure,table,img,ul,ol";

/** Fetch a webpage's HTML through the Rust proxy (avoids CORS).
 *  Falls back to fetch() outside Tauri (vite dev). */
async function fetchPageHtml(url: string): Promise<{ title: string; html: string }> {
  let html = "";
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const res = await invoke<{ status: number; body: string }>("http_request", {
      url,
      method: "GET",
      headers: { "User-Agent": "MintMD/0.1 (web clipper)" },
      body: "",
      timeoutSec: 20,
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    html = res.body;
  } catch {
    // browser dev fallback (subject to page CORS)
    const resp = await fetch(url, { mode: "cors" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    html = await resp.text();
  }
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? titleMatch[1].trim() : url;
  return { title, html: sanitizeHtml(html, url) };
}

function sanitizeHtml(html: string, base: string): string {
  // Strip scripts/styles-onload that could escape the sandbox-ish view.
  let out = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "");

  // Rewrite relative URLs so images/links resolve against the original page.
  try {
    const doc = new DOMParser().parseFromString(out, "text/html");
    const absolutize = (attr: string) => {
      doc.querySelectorAll(`[${attr}]`).forEach((el) => {
        const v = el.getAttribute(attr) || "";
        if (v && !/^(https?:|data:|#|javascript:)/i.test(v)) {
          try {
            el.setAttribute(attr, new URL(v, base).toString());
          } catch {
            /* keep as-is */
          }
        }
      });
    };
    absolutize("src");
    absolutize("href");
    return doc.documentElement.outerHTML;
  } catch {
    return out;
  }
}

export interface WebClipperProps {
  open: boolean;
  onClose: () => void;
  onInsert: (markdown: string) => void;
}

export function WebClipper({ open, onClose, onInsert }: WebClipperProps) {
  const { t } = useI18n();
  const showToast = useUi((s) => s.showToast);
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [pageHtml, setPageHtml] = useState("");
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [dragging, setDragging] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const rectEl = useRef<HTMLElement | null>(null);

  const load = useCallback(async (target?: string) => {
    const u = (target ?? url).trim();
    if (!u) return;
    const normalized = /^https?:\/\//i.test(u) ? u : `https://${u}`;
    setLoading(true);
    setError(null);
    try {
      const { title: t, html } = await fetchPageHtml(normalized);
      setTitle(t);
      setPageHtml(html);
      setUrl(normalized);
      setSelected(new Map());
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [url]);

  // Attach selection behaviors when the iframe loads
  const onFrameLoad = () => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    const style = doc.createElement("style");
    style.textContent = SELECTION_CSS;
    doc.head?.appendChild(style);

    const toggle = (el: Element) => {
      const id = el.getAttribute("data-mint-id") || "";
      if (!id) return;
      setSelected((prev) => {
        const next = new Map(prev);
        if (next.has(id)) {
          next.delete(id);
          el.classList.remove("mint-clip-select");
        } else {
          next.set(id, (el as HTMLElement).outerHTML);
          el.classList.add("mint-clip-select");
        }
        return next;
      });
    };

    const blocks = Array.from(doc.querySelectorAll(BLOCK_SELECTOR));
    blocks.forEach((el, i) => {
      const id = `blk-${i}`;
      el.setAttribute("data-mint-id", id);
      el.addEventListener("mouseenter", () => el.classList.add("mint-clip-hover"));
      el.addEventListener("mouseleave", () => el.classList.remove("mint-clip-hover"));
      el.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        toggle(el);
      });
    });

    // Rectangle drag selection
    const onMouseDown = (ev: MouseEvent) => {
      if (ev.button !== 0) return;
      dragStart.current = { x: ev.clientX, y: ev.clientY };
      setDragging(true);
      const rect = doc.createElement("div");
      rect.className = "mint-clip-rect";
      doc.body.appendChild(rect);
      rectEl.current = rect;
    };
    const onMouseMove = (ev: MouseEvent) => {
      const start = dragStart.current;
      const rect = rectEl.current;
      if (!start || !rect) return;
      const x = Math.min(start.x, ev.clientX);
      const y = Math.min(start.y, ev.clientY);
      const w = Math.abs(ev.clientX - start.x);
      const h = Math.abs(ev.clientY - start.y);
      rect.style.left = `${x}px`;
      rect.style.top = `${y}px`;
      rect.style.width = `${w}px`;
      rect.style.height = `${h}px`;
    };
    const onMouseUp = (ev: MouseEvent) => {
      const start = dragStart.current;
      const rect = rectEl.current;
      rect?.remove();
      rectEl.current = null;
      dragStart.current = null;
      setDragging(false);
      if (!start) return;
      const x1 = Math.min(start.x, ev.clientX);
      const y1 = Math.min(start.y, ev.clientY);
      const x2 = Math.max(start.x, ev.clientX);
      const y2 = Math.max(start.y, ev.clientY);
      // tiny drag → treat as click (already handled by element click)
      if (x2 - x1 < 6 && y2 - y1 < 6) return;

      setSelected((prev) => {
        const next = new Map(prev);
        blocks.forEach((el) => {
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const inside = cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2;
          const id = el.getAttribute("data-mint-id") || "";
          if (!id) return;
          if (inside) {
            if (!next.has(id)) {
              next.set(id, (el as HTMLElement).outerHTML);
              el.classList.add("mint-clip-select");
            }
          } else if (next.has(id)) {
            // keep already-clicked items; drag only adds
          }
        });
        return next;
      });
    };

    doc.addEventListener("mousedown", onMouseDown);
    doc.addEventListener("mousemove", onMouseMove);
    doc.addEventListener("mouseup", onMouseUp);
  };

  const selectedHtml = () => [...selected.values()].join("\n");

  const buildNote = () =>
    clipToNote({
      title,
      url,
      markdown: htmlToMarkdown(selectedHtml()),
    });

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal web-clipper" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t("clip.title")}</h2>
          <button type="button" className="icon-btn" title={t("common.close")} aria-label={t("common.close")} onClick={onClose}>
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="clip-bar">
          <input
            className="find-input"
            placeholder={t("clip.urlPlaceholder")}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void load();
            }}
          />
          <button
            type="button"
            className="primary-btn"
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? t("clip.loading") : t("clip.load")}
          </button>
        </div>

        {error && (
          <div className="diagram-error" style={{ display: "block" }}>
            {error}
          </div>
        )}

        <div className="clip-body">
          <div className="clip-stage">
            <div className="clip-hint">
              {t("clip.hint")}{" "}
              <b>{t("clip.selectedCount", { count: selected.size })}</b>
            </div>
            <iframe
              ref={frameRef}
              title={t("clip.previewFrame")}
              className="clip-frame"
              srcDoc={pageHtml || `<p style='padding:24px;color:#888'>${t("clip.empty")}</p>`}
              sandbox="allow-same-origin"
              onLoad={onFrameLoad}
            />
          </div>

          <div className="clip-preview">
            <div className="clip-hint">{t("clip.previewTitle")}</div>
            <pre className="clip-md-preview">
              {selected.size
                ? buildNote().slice(0, 4000)
                : t("clip.previewEmpty")}
            </pre>
          </div>
        </div>

        <div className="ie-footer">
          <span className="about-text">
            {title ? `《${title}》` : ""}
            {dragging ? ` · ${t("clip.dragging")}` : ""}
          </span>
          <div className="ie-footer-actions">
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                setSelected(new Map());
                frameRef.current?.contentDocument
                  ?.querySelectorAll(".mint-clip-select")
                  .forEach((el) => el.classList.remove("mint-clip-select"));
              }}
            >
              {t("clip.clear")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                const doc = frameRef.current?.contentDocument;
                if (!doc) return;
                const map = new Map<string, string>();
                doc.querySelectorAll(BLOCK_SELECTOR).forEach((el, i) => {
                  map.set(`blk-${i}`, (el as HTMLElement).outerHTML);
                  el.classList.add("mint-clip-select");
                });
                setSelected(map);
              }}
            >
              {t("clip.selectAll")}
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={!selected.size}
              onClick={() => {
                onInsert(buildNote());
                showToast(t("toast.clipInserted", { count: selected.size }));
                onClose();
              }}
            >
              {t("clip.insert", { count: selected.size })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
