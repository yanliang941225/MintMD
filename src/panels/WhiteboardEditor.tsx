import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Excalidraw } from "@excalidraw/excalidraw";
// Excalidraw ships unstyled DOM — without this CSS the canvas renders broken
import "@excalidraw/excalidraw/index.css";
import { Icon } from "../ui/Icon";
import { useI18n, getLocale } from "../i18n";
import { ShapePalette } from "./ShapePalette";
import { ClassEditor, type ClassSpec } from "./ClassEditor";
import {
  classBoxCustom,
  estimateTextWidth,
  refitTextFontSize,
  scaleSymbol,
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

/**
 * Repair text elements loaded from an older saved board. Previously stored
 * elements omitted `autoResize`; Excalidraw then treats them as wrap-to-width
 * and a narrow stored width stacks every glyph vertically. Standalone text
 * must fit its content; text bound to a container wraps to that container.
 */
function repairSceneElements(els: unknown[]): unknown[] {
  return els.map((raw) => {
    const e = raw as Record<string, unknown> & {
      type: string;
      text?: string;
      fontSize?: number;
      lineHeight?: number;
      containerId?: string | null;
      autoResize?: boolean;
      width?: number;
      height?: number;
    };
    if (e.type !== "text") return raw;
    const size = e.fontSize ?? 15;
    const bound = !!e.containerId;
    e.autoResize = bound ? false : true;
    if (!bound) {
      e.width = estimateTextWidth(e.text ?? "", size);
      e.height = (e.lineHeight ?? 1.25) * size;
    }
    return e;
  });
}

export function parseScene(source: string): WhiteboardScene {
  try {
    const parsed = JSON.parse(source) as Partial<WhiteboardScene>;
    return {
      type: "excalidraw",
      version: 2,
      elements: Array.isArray(parsed.elements)
        ? repairSceneElements(parsed.elements)
        : [],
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

type SnapRect = { x: number; y: number; width: number; height: number };

/** Distance from a point to a bounding box (0 when the point is inside). */
function rectPointDistance(px: number, py: number, r: SnapRect): number {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.width));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.height));
  return Math.hypot(dx, dy);
}

/** Closest point on a bounding box to the given point (perimeter clamp). */
function clampToRect(px: number, py: number, r: SnapRect): { x: number; y: number } {
  return {
    x: Math.min(Math.max(px, r.x), r.x + r.width),
    y: Math.min(Math.max(py, r.y), r.y + r.height),
  };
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
  const [classEditorOpen, setClassEditorOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<{
    spec: { name: string; attributes: string[]; methods: string[] };
    groupId: string | null;
    x: number;
    y: number;
  } | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dropCascade = useRef(0);
  /** Wired by the connect-layer effect; called on every Excalidraw change. */
  const syncAnchorsRef = useRef<() => void>(() => {});
  /** Wired by the connect-layer effect; paints the live snap target while a line is dragged. */
  const snapHintRef = useRef<(r: SnapRect | null) => void>(() => {});
  const excalidrawApi = useRef<{
    getSceneElements: () => unknown[];
    getAppState: () => Record<string, unknown>;
    updateScene: (s: { elements: unknown[] }) => void;
  } | null>(null);
  const latest = useRef<WhiteboardScene>(scene);
  const [selText, setSelText] = useState<{ value: number } | null>(null);
  /** Mount node inside Excalidraw's 字体大小 fieldset (right-side panel). */
  const [fontHost, setFontHost] = useState<HTMLDivElement | null>(null);

  type TextEl = {
    id: string;
    type: string;
    fontSize: number;
    isDeleted?: boolean;
  };

  /** Selected text elements from the live Excalidraw scene. */
  const getSelectedTexts = useCallback((): TextEl[] => {
    const api = excalidrawApi.current;
    if (!api) return [];
    const els = api.getSceneElements() as TextEl[];
    const state = api.getAppState() as {
      selectedElementIds?: Record<string, boolean>;
      editingTextElement?: { id: string } | null;
    };
    const sel = state.selectedElementIds ?? {};
    // While editing a text box it may not be listed in selectedElementIds,
    // so also match the element currently being edited.
    const editingId = state.editingTextElement?.id ?? null;
    return els.filter(
      (e) =>
        !e.isDeleted &&
        e.type === "text" &&
        (sel[e.id] || e.id === editingId),
    );
  }, []);

  /** Apply a numeric font size to every selected text element (8–120 px). */
  const applyFontSize = useCallback(
    (size: number) => {
      const api = excalidrawApi.current;
      if (!api) return;
      const texts = getSelectedTexts();
      if (!texts.length) return;
      const clamped = Math.min(120, Math.max(8, Math.round(size) || 8));
      const selIds = new Set(texts.map((t) => t.id));
      // Shallow-copy the WHOLE scene: refit also grows bound containers, and
      // mutating Excalidraw's stored elements directly would corrupt them.
      const next = api
        .getSceneElements()
        .map((e) => ({ ...(e as Record<string, unknown>) }));
      refitTextFontSize(next as never, selIds, clamped);
      api.updateScene({ elements: next as unknown[] });
      setSelText({ value: clamped });
      setDirty(true);
    },
    [getSelectedTexts],
  );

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

  /** Scene-space center of the current viewport (where new symbols land). */
  const getViewportCenter = useCallback((): { x: number; y: number } => {
    const api = excalidrawApi.current as unknown as {
      getAppState: () => {
        zoom?: { value: number };
        scrollX?: number;
        scrollY?: number;
        offsetLeft?: number;
        offsetTop?: number;
        width?: number;
        height?: number;
      };
    } | null;
    if (!api) return { x: 240, y: 200 };
    const s = api.getAppState();
    const zoom = s.zoom?.value ?? 1;
    const w = s.width ?? 800;
    const h = s.height ?? 600;
    return {
      x: w / 2 / zoom - (s.scrollX ?? 0),
      y: h / 2 / zoom - (s.scrollY ?? 0),
    };
  }, []);

  /** Small cascade so consecutive drops don't stack exactly on top. */
  const dropPos = useCallback(() => {
    const c = getViewportCenter();
    dropCascade.current = (dropCascade.current + 1) % 5;
    const k = dropCascade.current;
    return { x: c.x - 60 + k * 18, y: c.y - 40 + k * 18 };
  }, [getViewportCenter]);

  /** Drop a palette symbol onto the canvas at a cascading position. */
  const insertPaletteItem = (item: PaletteItem) => {
    if (item.needsEdit === "class") {
      // collect name / attributes / methods first
      setEditingClass(null);
      setClassEditorOpen(true);
      return;
    }
    const { x, y } = dropPos();
    const els = scaleSymbol(item.build(x, y));
    if (item.isConnector) autoBindConnectors(els);
    appendElements(els);
    // keep the fresh symbols in view
    window.setTimeout(() => {
      const api = excalidrawApi.current as unknown as {
        scrollToContent?: (els: unknown[], opts?: Record<string, unknown>) => void;
        getSceneElements: () => unknown[];
      } | null;
      if (api?.scrollToContent && els[0]) {
        try {
          api.scrollToContent(els, { fitToViewport: false, animate: true });
        } catch {
          /* older API shape */
        }
      }
    }, 30);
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
        let bestD = 220; // snap radius, measured to the box edge
        for (const el of existing) {
          if (el.id === excludeId) continue;
          if (!bindableKinds.has(el.type)) continue;
          const d = rectPointDistance(pt.x, pt.y, el);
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

  /**
   * Bind arrows whose endpoints sit near a shape (snap-to-element).
   * Covers arrows the user draws by hand, not just palette connectors.
   */
  const snapUnboundArrows = useCallback((els: unknown[]): unknown[] => {
    type E = {
      type: string;
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
      points?: number[][];
      startBinding?: { elementId: string } | null;
      endBinding?: { elementId: string } | null;
      boundElements?: unknown[] | null;
      isDeleted?: boolean;
    };
    const list = els as E[];
    const shapes = list.filter(
      (e) =>
        !e.isDeleted &&
        (e.type === "rectangle" || e.type === "ellipse" || e.type === "diamond"),
    );
    if (!shapes.length) return els;
    let changed = false;
    const patched = new Map<string, E>();
    const getShape = (s: E) => {
      let p = patched.get(s.id);
      if (!p) {
        p = { ...s };
        patched.set(s.id, p);
      }
      return p;
    };

    const nearest = (px: number, py: number, exclude: string) => {
      let best: E | null = null;
      let bestD = 100; // snap radius (scene units, measured to the box edge)
      for (const s of shapes) {
        if (s.id === exclude) continue;
        const d = rectPointDistance(px, py, s);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return best;
    };

    const out = list.map((e) => {
      if (e.isDeleted || (e.type !== "arrow" && e.type !== "line")) return e;
      const pts = e.points ?? [
        [0, 0],
        [e.width, e.height],
      ];
      const s0 = { x: e.x + pts[0][0], y: e.y + pts[0][1] };
      const s1 = {
        x: e.x + pts[pts.length - 1][0],
        y: e.y + pts[pts.length - 1][1],
      };
      const copy = { ...e };
      if (!copy.startBinding) {
        const n = nearest(s0.x, s0.y, e.id);
        if (n) {
          copy.startBinding = { elementId: n.id, focus: 0, gap: 4 } as never;
          const target = getShape(n);
          target.boundElements = [
            ...(target.boundElements ?? []),
            { id: e.id, type: "arrow" },
          ];
          changed = true;
        }
      }
      if (!copy.endBinding) {
        const n = nearest(s1.x, s1.y, e.id);
        if (n && n.id !== (copy.startBinding as { elementId?: string } | null)?.elementId) {
          copy.endBinding = { elementId: n.id, focus: 0, gap: 4 } as never;
          const target = getShape(n);
          target.boundElements = [
            ...(target.boundElements ?? []),
            { id: e.id, type: "arrow" },
          ];
          changed = true;
        }
      }
      return copy;
    });
    if (!changed) return els;
    // merge patched shapes back into the result
    return out.map((e) => patched.get((e as E).id) ?? e);
  }, []);

  /**
   * Drag-from-anchor connect: when exactly one shape is selected we paint
   * edge-midpoint dots on it — dragging from a dot draws an arrow that
   * snaps to the nearest shape on release. No separate "connect" tool.
   */
  useEffect(() => {
    const host = canvasRef.current;
    if (!host) return;
    const layer = document.createElement("div");
    layer.className = "wb-connect-layer";
    document.body.appendChild(layer);
    let preview: SVGElement | null = null;

    type ShapeEl = {
      id: string;
      type: string;
      x: number;
      y: number;
      width: number;
      height: number;
      isDeleted?: boolean;
    };

    const toScreen = (sx: number, sy: number) => {
      const api = excalidrawApi.current as unknown as {
        getAppState: () => {
          zoom?: { value: number };
          scrollX?: number;
          scrollY?: number;
        };
      } | null;
      const s = api?.getAppState() ?? {};
      const zoom = s.zoom?.value ?? 1;
      const rect = host.getBoundingClientRect();
      return {
        x: (sx + (s.scrollX ?? 0)) * zoom + rect.left,
        y: (sy + (s.scrollY ?? 0)) * zoom + rect.top,
      };
    };
    const toScene = (cx: number, cy: number) => {
      const api = excalidrawApi.current as unknown as {
        getAppState: () => {
          zoom?: { value: number };
          scrollX?: number;
          scrollY?: number;
        };
      } | null;
      const s = api?.getAppState() ?? {};
      const zoom = s.zoom?.value ?? 1;
      const rect = host.getBoundingClientRect();
      return {
        x: (cx - rect.left) / zoom - (s.scrollX ?? 0),
        y: (cy - rect.top) / zoom - (s.scrollY ?? 0),
      };
    };

    const BINDABLE = ["rectangle", "ellipse", "diamond"];
    const nearestShape = (
      pt: { x: number; y: number },
      excludeId: string,
      all: ShapeEl[],
    ): { shape: ShapeEl; snap: { x: number; y: number } } | null => {
      let best: ShapeEl | null = null;
      let bestD = 100; // snap radius (scene units, measured to the box edge)
      for (const s of all) {
        if (s.id === excludeId || s.isDeleted) continue;
        if (!BINDABLE.includes(s.type)) continue;
        const d = rectPointDistance(pt.x, pt.y, s);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      if (!best) return null;
      return { shape: best, snap: clampToRect(pt.x, pt.y, best) };
    };

    const commitArrow = (
      from: { x: number; y: number },
      to: { x: number; y: number },
      fromShapeId: string,
      targetEl: ShapeEl | null,
    ) => {
      const api = excalidrawApi.current as unknown as {
        getSceneElements: () => unknown[];
        updateScene: (s: { elements: unknown[] }) => void;
      } | null;
      if (!api) return;
      const els = api.getSceneElements() as unknown as ShapeEl[];
      const live = els.filter((e) => !e.isDeleted);
      const target = targetEl ?? nearestShape(to, fromShapeId, live)?.shape ?? null;
      const arrow = {
        id: `pal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        type: "arrow",
        x: from.x,
        y: from.y,
        width: Math.max(Math.abs(to.x - from.x), 1),
        height: Math.max(Math.abs(to.y - from.y), 1),
        angle: 0,
        strokeColor: "#1e1e1e",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 0,
        opacity: 100,
        groupIds: [],
        roundness: { type: 2 },
        seed: Math.floor(Math.random() * 2 ** 31),
        version: 1,
        versionNonce: Math.floor(Math.random() * 2 ** 31),
        isDeleted: false,
        points: [
          [0, 0],
          [to.x - from.x, to.y - from.y],
        ],
        startArrowhead: null,
        endArrowhead: "arrow",
        startBinding: { elementId: fromShapeId, focus: 0, gap: 4 },
        endBinding: target
          ? { elementId: target.id, focus: 0, gap: 4 }
          : null,
        boundElements: null,
        updated: Date.now(),
        link: null,
        locked: false,
      };
      const next = live.map((e) => {
        if (e.id === fromShapeId || (target && e.id === target.id)) {
          return {
            ...e,
            boundElements: [
              ...(((e as { boundElements?: unknown[] }).boundElements as unknown[]) ?? []),
              { id: arrow.id, type: "arrow" },
            ],
          };
        }
        return e;
      });
      api.updateScene({ elements: [...next, arrow] as unknown[] });
    };

    const syncDots = () => {
      const api = excalidrawApi.current as unknown as {
        getSceneElements: () => unknown[];
        getAppState: () => { selectedElementIds?: Record<string, boolean> };
      } | null;
      if (!api) return;
      const s = api.getAppState();
      const selected = Object.keys(s.selectedElementIds ?? {}).filter(
        (k) => s.selectedElementIds?.[k],
      );
      // Selective wipe — innerHTML="" would also eat the live snap hint
      // that onChange painted earlier in the same tick.
      layer
        .querySelectorAll(".wb-anchor-dot, .wb-connect-preview")
        .forEach((n) => n.remove());
      preview = null;
      if (selected.length !== 1) return;
      const els = api.getSceneElements() as unknown as ShapeEl[];
      const shape = els.find(
        (e) => e.id === selected[0] && ["rectangle", "ellipse", "diamond"].includes(e.type),
      );
      if (!shape) return;
      const anchors = [
        { x: shape.x + shape.width / 2, y: shape.y },
        { x: shape.x + shape.width, y: shape.y + shape.height / 2 },
        { x: shape.x + shape.width / 2, y: shape.y + shape.height },
        { x: shape.x, y: shape.y + shape.height / 2 },
      ];
      for (const a of anchors) {
        const p = toScreen(a.x, a.y);
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "wb-anchor-dot";
        dot.style.left = `${p.x}px`;
        dot.style.top = `${p.y}px`;
        dot.title = "拖拽连线";
        dot.addEventListener("pointerdown", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const api = excalidrawApi.current;
          const liveShapes = ((api?.getSceneElements() ?? []) as ShapeEl[]).filter(
            (e) => !e.isDeleted,
          );
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.classList.add("wb-connect-preview");
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          const start = toScreen(a.x, a.y);
          line.setAttribute("x1", String(start.x));
          line.setAttribute("y1", String(start.y));
          line.setAttribute("x2", String(start.x));
          line.setAttribute("y2", String(start.y));
          svg.appendChild(line);
          layer.appendChild(svg);
          preview = svg;
          // Snap the endpoint to the nearest shape's perimeter while dragging.
          const resolve = (clientX: number, clientY: number) => {
            const pt = toScene(clientX, clientY);
            const hit = nearestShape(pt, shape.id, liveShapes);
            return { hit, end: hit ? hit.snap : pt };
          };
          const move = (mv: PointerEvent) => {
            const { hit, end } = resolve(mv.clientX, mv.clientY);
            const sp = toScreen(end.x, end.y);
            line.setAttribute("x2", String(sp.x));
            line.setAttribute("y2", String(sp.y));
            svg.classList.toggle("is-snapped", !!hit);
          };
          const up = (uv: PointerEvent) => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            if (preview) {
              preview.remove();
              preview = null;
            }
            const { hit, end } = resolve(uv.clientX, uv.clientY);
            commitArrow({ x: a.x, y: a.y }, end, shape.id, hit?.shape ?? null);
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
        });
        layer.appendChild(dot);
      }
    };

    /**
     * Live snap target while dragging an arrow/line: outline the shape the
     * endpoint will bind to on release. Re-attaches if anything removed the
     * node (syncDots only wipes its own dots/preview now).
     */
    let snapHint: HTMLDivElement | null = null;
    const showSnapHint = (r: (SnapRect & { kind?: string }) | null) => {
      if (!r) {
        snapHint?.remove();
        snapHint = null;
        return;
      }
      if (!snapHint || !snapHint.isConnected) {
        snapHint = document.createElement("div");
        snapHint.className = "wb-snap-hint";
        layer.appendChild(snapHint);
      }
      const api = excalidrawApi.current as unknown as {
        getAppState: () => { zoom?: { value: number } };
      } | null;
      const zoom = api?.getAppState().zoom?.value ?? 1;
      const p = toScreen(r.x, r.y);
      snapHint.style.left = `${p.x}px`;
      snapHint.style.top = `${p.y}px`;
      snapHint.style.width = `${r.width * zoom}px`;
      snapHint.style.height = `${r.height * zoom}px`;
      snapHint.dataset.kind = r.kind ?? "";
    };

    syncDots();
    syncAnchorsRef.current = syncDots;
    snapHintRef.current = showSnapHint;
    const onSel = () => syncDots();
    document.addEventListener("selectionchange", onSel);
    return () => {
      syncAnchorsRef.current = () => {};
      snapHintRef.current = () => {};
      document.removeEventListener("selectionchange", onSel);
      layer.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [excalidrawApi.current]);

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
    const { x, y } = dropPos();
    appendElements(scaleSymbol(classBoxCustom(x, y, spec.name, spec.attributes, spec.methods)));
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

  /**
   * Inject the numeric font-size control into Excalidraw's own 字体大小
   * fieldset (right panel, right under 字体) — where users look for it.
   * The native S/M/L/XL radios stay hidden by CSS; the fieldset legend
   * doubles as the section label. The panel mounts/unmounts with the
   * selection, so a MutationObserver re-attaches the host node.
   */
  useEffect(() => {
    const stage = canvasRef.current;
    if (!stage) return;
    let mount: HTMLDivElement | null = null;
    let raf = 0;
    const sync = () => {
      raf = 0;
      const fs = stage.querySelector(
        '.panelColumn fieldset:has(input[name="font-size"])',
      ) as HTMLElement | null;
      if (fs && mount?.isConnected && mount.parentElement === fs) return;
      mount?.remove();
      mount = null;
      if (fs) {
        mount = document.createElement("div");
        mount.className = "wb-font-mount";
        fs.appendChild(mount);
      }
      setFontHost(mount);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(sync);
    };
    sync();
    const mo = new MutationObserver(schedule);
    mo.observe(stage, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
      mount?.remove();
      setFontHost(null);
    };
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

        {fontHost &&
          selText &&
          createPortal(
            <div
              className="wb-font-toolbar"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="wb-font-step"
                aria-label="-"
                onClick={() => applyFontSize(selText.value - 1)}
              >
                −
              </button>
              <input
                type="number"
                min={8}
                max={120}
                step={1}
                className="wb-font-input"
                aria-label={t("whiteboard.fontSize")}
                value={selText.value}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) applyFontSize(n);
                }}
              />
              <button
                type="button"
                className="wb-font-step"
                aria-label="+"
                onClick={() => applyFontSize(selText.value + 1)}
              >
                +
              </button>
            </div>,
            fontHost,
          )}

        <div className={`whiteboard-stage${paletteOpen ? " has-palette" : ""}`}>
          {paletteOpen && <ShapePalette onInsert={insertPaletteItem} />}
          <div className="whiteboard-canvas" ref={canvasRef} onDoubleClick={onStageDoubleClick}>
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
              const drawing = (appState as { newElement?: unknown; draggingElement?: unknown }).newElement
                || (appState as { draggingElement?: unknown }).draggingElement;
              // Live snap feedback: while dragging an arrow/line, outline the
              // shape whose edge the endpoint is close enough to bind to
              // (same 100-unit radius snapUnboundArrows uses on release).
              // The in-progress element arrives as appState.newElement —
              // draggingElement is not exposed on onChange's appState.
              type DragEl = {
                id: string;
                type: string;
                x: number;
                y: number;
                points?: number[][];
              };
              const drag = (appState as { newElement?: DragEl | null }).newElement;
              if (drawing && drag && (drag.type === "arrow" || drag.type === "line")) {
                const pts = drag.points?.length ? drag.points : [[0, 0]];
                const ends = [
                  { x: drag.x + pts[0][0], y: drag.y + pts[0][1] },
                  { x: drag.x + pts[pts.length - 1][0], y: drag.y + pts[pts.length - 1][1] },
                ];
                let best: (SnapRect & { kind: string }) | null = null;
                let bestD = 100;
                for (const raw of elements as unknown as {
                  id: string;
                  type: string;
                  isDeleted?: boolean;
                  x: number;
                  y: number;
                  width: number;
                  height: number;
                }[]) {
                  if (raw.isDeleted || raw.id === drag.id) continue;
                  if (
                    raw.type !== "rectangle" &&
                    raw.type !== "ellipse" &&
                    raw.type !== "diamond"
                  )
                    continue;
                  for (const end of ends) {
                    const d = rectPointDistance(end.x, end.y, raw);
                    if (d < bestD) {
                      bestD = d;
                      best = { x: raw.x, y: raw.y, width: raw.width, height: raw.height, kind: raw.type };
                    }
                  }
                }
                snapHintRef.current(best);
              } else {
                snapHintRef.current(null);
              }
              // Snap-to-shape only once the arrow is released
              const source = elements as unknown as unknown[];
              const snapped = drawing ? source : snapUnboundArrows(source);
              latest.current = {
                type: "excalidraw",
                version: 2,
                elements: snapped as unknown[],
                appState: appState as unknown as Record<string, unknown>,
                files: files as unknown as Record<string, unknown>,
              };
              setDirty(true);
              // selection moved → repaint the connect-anchor dots
              syncAnchorsRef.current();
              // keep the numeric font-size control in sync with the selection
              const texts = getSelectedTexts();
              const nextSize = texts.length ? Math.round(texts[0].fontSize) : null;
              const prevSize = selText?.value ?? null;
              if (prevSize !== nextSize) {
                setSelText(nextSize === null ? null : { value: nextSize });
              }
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
                // Read the LIVE scene — latest.current only refreshes on
                // onChange, and updateScene (palette inserts) can lag behind
                // a quick save, which used to persist an empty board.
                const api = excalidrawApi.current as unknown as {
                  getSceneElements: () => unknown[];
                  getAppState: () => Record<string, unknown>;
                } | null;
                const live: WhiteboardScene = api
                  ? {
                      type: "excalidraw",
                      version: 2,
                      elements: api.getSceneElements(),
                      appState: sanitizeAppState(api.getAppState()),
                      files: latest.current.files ?? {},
                    }
                  : latest.current;
                onSave(serializeScene(live));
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
