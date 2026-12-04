import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
// Excalidraw ships unstyled DOM — without this CSS the canvas renders broken
import "@excalidraw/excalidraw/index.css";
import { Icon } from "../ui/Icon";
import { useI18n, getLocale } from "../i18n";
import { ShapePalette } from "./ShapePalette";
import { ClassEditor, type ClassSpec } from "./ClassEditor";
import {
  classBoxCustom,
  nextDropPosition,
  type PaletteItem,
} from "./whiteboard-palette";

/** Minimal shape of an Excalidraw scene we persist inside the diagram block. */
export interface WhiteboardScene {
  type: "excalidraw";
  version: 2;
  elements: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
}

export function parseScene(source: string): WhiteboardScene {
  try {
    const parsed = JSON.parse(source) as Partial<WhiteboardScene>;
    return {
      type: "excalidraw",
      version: 2,
      elements: Array.isArray(parsed.elements) ? parsed.elements : [],
      appState: sanitizeAppState(parsed.appState),
      files: parsed.files ?? {},
    };
  } catch {
    return { type: "excalidraw", version: 2, elements: [], appState: {}, files: {} };
  }
}

/**
 * Excalidraw keeps runtime-only keys (collaborators is a Map, not JSON) in
 * appState. Feeding a serialized copy back crashes InteractiveCanvas —
 * keep only the presentation bits that survive JSON.
 */
function sanitizeAppState(raw?: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  if (!raw || typeof raw !== "object") return safe;
  const allow = new Set([
    "viewBackgroundColor",
    "gridSize",
    "gridStep",
    "gridModeEnabled",
    "zenModeEnabled",
    "theme",
    "zoom",
    "scrollX",
    "scrollY",
    "strokeWidth",
    "strokeStyle",
    "fillStyle",
    "roughness",
    "opacity",
    "fontSize",
    "textAlign",
    "currentItemFontFamily",
  ]);
  for (const key of allow) {
    if (key in raw) safe[key] = raw[key];
  }
  return safe;
}

export function serializeScene(scene: WhiteboardScene): string {
  return JSON.stringify(scene);
}

export interface WhiteboardEditorProps {
  /** Current scene JSON (string). */
  value: string;
  onSave: (sceneJson: string) => void;
  onClose: () => void;
}

/** Full-screen-ish modal hosting the Excalidraw canvas. */
export function WhiteboardEditor({ value, onSave, onClose }: WhiteboardEditorProps) {
  const { t } = useI18n();
  const scene = useMemo(() => parseScene(value), [value]);
  const [dirty, setDirty] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [connectActive, setConnectActive] = useState(false);
  const [classEditorOpen, setClassEditorOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<{
    spec: { name: string; attributes: string[]; methods: string[] };
    groupId: string | null;
    x: number;
    y: number;
  } | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const excalidrawApi = useRef<{
    getSceneElements: () => unknown[];
    getAppState: () => Record<string, unknown>;
    updateScene: (s: { elements: unknown[] }) => void;
  } | null>(null);
  const latest = useRef<WhiteboardScene>(scene);

  const toggleFullscreen = useCallback(() => {
    const el = modalRef.current;
    if (!el) {
      setFullscreen((v) => !v);
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
    } else {
      void el.requestFullscreen?.().then(
        () => setFullscreen(true),
        () => setFullscreen((v) => !v), // fallback: CSS-only fullscreen
      );
    }
  }, []);

  /** Append generated elements to the scene. */
  const appendElements = (els: unknown[]) => {
    const api = excalidrawApi.current;
    if (!api || !els.length) return;
    const current = api
      .getSceneElements()
      .filter((e) => !(e as { isDeleted?: boolean }).isDeleted);
    api.updateScene({ elements: [...current, ...els] });
    setDirty(true);
  };

  /** Drop a palette symbol onto the canvas at a cascading position. */
  const insertPaletteItem = (item: PaletteItem) => {
    if (item.needsEdit === "class") {
      // collect name / attributes / methods first
      setEditingClass(null);
      setClassEditorOpen(true);
      return;
    }
    const { x, y } = nextDropPosition();
    const els = item.build(x, y);
    if (item.isConnector) autoBindConnectors(els);
    appendElements(els);
  };

  /**
   * Bind a freshly inserted arrow to the nearest bindable shapes at its
   * endpoints so the connection is real (moves with the shapes).
   */
  const autoBindConnectors = (els: unknown[]) => {
    const api = excalidrawApi.current;
    if (!api) return;
    type E = {
      type: string;
      x: number;
      y: number;
      width: number;
      height: number;
      id: string;
      startBinding?: unknown;
      endBinding?: unknown;
      points?: number[][];
      boundElements?: unknown[] | null;
    };
    const arrows = els.filter((e) => (e as E).type === "arrow") as E[];
    if (!arrows.length) return;
    const existing = (
      api.getSceneElements() as unknown as E[]
    ).filter((e) => !("isDeleted" in e && (e as { isDeleted?: boolean }).isDeleted));

    const bindableKinds = new Set(["rectangle", "ellipse", "diamond"]);

    for (const a of arrows) {
      const pts = a.points ?? [[0, 0], [a.width, a.height]];
      const s = { x: a.x + pts[0][0], y: a.y + pts[0][1] };
      const e = {
        x: a.x + pts[pts.length - 1][0],
        y: a.y + pts[pts.length - 1][1],
      };
      const find = (pt: { x: number; y: number }, excludeId: string) => {
        let best: E | null = null;
        let bestD = 220; // snap radius
        for (const el of existing) {
          if (el.id === excludeId) continue;
          if (!bindableKinds.has(el.type)) continue;
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          const d = Math.hypot(cx - pt.x, cy - pt.y);
          if (d < bestD) {
            bestD = d;
            best = el;
          }
        }
        return best;
      };
      const start = find(s, a.id);
      const end = find(e, a.id);
      if (start) {
        a.startBinding = {
          elementId: start.id,
          focus: 0,
          gap: 4,
        };
        start.boundElements = [
          ...(start.boundElements ?? []),
          { id: a.id, type: "arrow" },
        ];
      }
      if (end && end.id !== start?.id) {
        a.endBinding = {
          elementId: end.id,
          focus: 0,
          gap: 4,
        };
        end.boundElements = [
          ...(end.boundElements ?? []),
          { id: a.id, type: "arrow" },
        ];
      }
    }
  };

  /** One-click: switch to the arrow tool so hovering shapes shows anchors. */
  const activateConnectTool = () => {
    const api = excalidrawApi.current as unknown as {
      setAppState?: (s: Record<string, unknown>) => void;
      setActiveTool?: (t: { type: string }) => void;
    } | null;
    setConnectActive((v) => !v);
    if (!api) return;
    // Excalidraw API exposes setActiveTool on the app instance in 0.18
    if (typeof api.setActiveTool === "function") {
      api.setActiveTool({ type: "arrow" });
    } else if (typeof api.setAppState === "function") {
      api.setAppState({ activeTool: { type: "arrow" } });
    }
  };

  const insertCustomClass = (spec: ClassSpec) => {
    if (editingClass) {
      // in-place update: drop the old class group, rebuild at the same spot
      const api = excalidrawApi.current;
      if (api) {
        const remaining = api
          .getSceneElements()
          .filter(
            (e) =>
              !(e as { isDeleted?: boolean }).isDeleted &&
              !(editingClass.groupId &&
                (e as { groupIds?: string[] }).groupIds?.includes(editingClass.groupId)),
          );
        api.updateScene({
          elements: [
            ...remaining,
            ...classBoxCustom(editingClass.x, editingClass.y, spec.name, spec.attributes, spec.methods),
          ],
        });
        setDirty(true);
        setEditingClass(null);
        return;
      }
    }
    const { x, y } = nextDropPosition();
    appendElements(classBoxCustom(x, y, spec.name, spec.attributes, spec.methods));
    setEditingClass(null);
  };

  /** Double-click a class box → reopen the structured editor. */
  const onStageDoubleClick = (e: React.MouseEvent) => {
    const api = excalidrawApi.current;
    const stage = e.currentTarget as HTMLElement;
    if (!api) return;
    const rect = stage.getBoundingClientRect();
    const state = api.getAppState() as {
      zoom?: { value: number };
      scrollX?: number;
      scrollY?: number;
    };
    const zoom = state.zoom?.value ?? 1;
    // Excalidraw viewport → scene conversion
    const sceneX = (e.clientX - rect.left) / zoom - (state.scrollX ?? 0);
    const sceneY = (e.clientY - rect.top) / zoom - (state.scrollY ?? 0);

    type SceneEl = {
      isDeleted?: boolean;
      x: number;
      y: number;
      width: number;
      height: number;
      groupIds?: string[];
      customData?: { type?: string; spec?: ClassSpec };
    };
    const els = api.getSceneElements() as unknown as SceneEl[];
    const hit = els.find((el) => {
      if (el.isDeleted || el.customData?.type !== "uml-class") return false;
      return (
        sceneX >= el.x &&
        sceneX <= el.x + el.width &&
        sceneY >= el.y &&
        sceneY <= el.y + el.height
      );
    });
    if (hit?.customData?.spec) {
      e.preventDefault();
      setEditingClass({
        spec: hit.customData.spec,
        groupId: hit.groupIds?.[0] ?? null,
        x: hit.x,
        y: hit.y,
      });
      setClassEditorOpen(true);
    }
  };

  // Excalidraw ships a "素材库 / Libraries" panel for importing external
  // .excalidrawlib packs — it is empty here and confuses users. Our left
  // palette is the real material library, so hide their entry.
  useEffect(() => {
    const root = document.querySelector(".whiteboard-stage");
    if (!root) return;
    const hide = () => {
      root.querySelectorAll("button, [role=\"menuitem\"], [role=\"button\"]").forEach((el) => {
        const label = (
          (el.getAttribute("title") || "") +
          " " +
          (el.getAttribute("aria-label") || "") +
          " " +
          (el.textContent || "")
        ).trim();
        if (/^(素材库|Libraries)$/.test(label) || /素材库|Libraries/.test(label)) {
          (el as HTMLElement).style.display = "none";
        }
      });
    };
    hide();
    const mo = new MutationObserver(hide);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  // Esc closes (the native fullscreen Esc is handled by the browser first)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !document.fullscreenElement) {
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={onKeyDown}>
      <div
        ref={modalRef}
        className={`modal whiteboard-modal${fullscreen ? " is-fullscreen" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            <Icon name="draw" size={18} /> {t("whiteboard.title")}
          </h2>
          <div className="whiteboard-head-actions">
            <button
              type="button"
              className={`ghost-btn${paletteOpen ? " is-on" : ""}`}
              title={t("palette.title")}
              aria-label={t("palette.title")}
              onClick={() => setPaletteOpen((v) => !v)}
            >
              <Icon name="chart" size={14} />
              {t("palette.title")}
            </button>
            <button
              type="button"
              className={`ghost-btn${fullscreen ? " is-on" : ""}`}
              title={t("whiteboard.fullscreen")}
              aria-label={t("whiteboard.fullscreen")}
              onClick={toggleFullscreen}
            >
              <Icon name="target" size={14} />
              {fullscreen ? t("whiteboard.exitFullscreen") : t("whiteboard.fullscreen")}
            </button>
            <button
              type="button"
              className="icon-btn"
              title={t("common.close")}
              aria-label={t("common.close")}
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>

        <div className={`whiteboard-stage${paletteOpen ? " has-palette" : ""}`}>
          {paletteOpen && (
            <ShapePalette
              onInsert={insertPaletteItem}
              onConnectTool={activateConnectTool}
              connectActive={connectActive}
            />
          )}
          <div className="whiteboard-canvas" onDoubleClick={onStageDoubleClick}>
          <Excalidraw
            initialData={{
              elements: scene.elements as never,
              appState: {
                ...sanitizeAppState(scene.appState),
                viewBackgroundColor:
                  (scene.appState?.viewBackgroundColor as string) || "#ffffff",
                // professional look: no hand-drawn "sketch" style
                currentItemRoughness: 0,
                currentItemFontFamily: 2,
                currentItemFillStyle: "solid",
                currentItemStrokeWidth: 1,
                collaborators: new Map(),
              } as never,
              files: (scene.files ?? {}) as never,
            }}
            langCode={getLocale() === "zh-CN" ? "zh-CN" : "en"}
            excalidrawAPI={(api) => {
              excalidrawApi.current = api as unknown as typeof excalidrawApi.current;
            }}
            onChange={(elements, appState, files) => {
              latest.current = {
                type: "excalidraw",
                version: 2,
                elements: elements as unknown[],
                appState: appState as unknown as Record<string, unknown>,
                files: files as unknown as Record<string, unknown>,
              };
              setDirty(true);
            }}
            UIOptions={{
              canvasActions: { toggleTheme: true },
            }}
          />
          </div>
        </div>

        {classEditorOpen && (
          <ClassEditor
            initial={editingClass?.spec}
            onConfirm={insertCustomClass}
            onClose={() => {
              setClassEditorOpen(false);
              setEditingClass(null);
            }}
          />
        )}

        <div className="ie-footer">
          <span className="about-text">
            {t("whiteboard.hint")}
            {dirty ? ` · ${t("whiteboard.unsaved")}` : ""}
          </span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("imgEditor.cancel")}
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                onSave(serializeScene(latest.current));
                onClose();
              }}
            >
              {t("imgEditor.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Render a scene to SVG string (used by the in-document preview). */
export async function sceneToSvg(scene: WhiteboardScene): Promise<string> {
  const { exportToSvg } = await import("@excalidraw/excalidraw");
  const svg = await exportToSvg({
    elements: scene.elements as never,
    files: (scene.files ?? {}) as never,
    appState: {
      exportBackground: true,
      viewBackgroundColor: "#ffffff",
      ...sanitizeAppState(scene.appState),
    } as never,
  });
  svg.setAttribute("width", "100%");
  svg.removeAttribute("height");
  svg.style.maxWidth = "100%";
  svg.style.height = "auto";
  return svg.outerHTML;
}
