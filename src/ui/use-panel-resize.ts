import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export interface PanelResizeOptions {
  /** Which edge the handle sits on. "right" = docked right, drag its left edge. */
  side: "left" | "right";
  /** Committed width from settings. */
  width: number;
  /** Persist the new width (called on pointer-up). */
  setWidth: (w: number) => void;
  min?: number;
  max?: number;
  defaultWidth?: number;
}

/**
 * Horizontal panel-width drag. Live-updates during the gesture, commits once
 * on release so persistence isn't spammed. Double-click restores the default.
 */
export function usePanelResize({
  side,
  width,
  setWidth,
  min = 280,
  max = 860,
  defaultWidth = 320,
}: PanelResizeOptions) {
  const [liveWidth, setLiveWidth] = useState<number | null>(null);
  const [resizing, setResizing] = useState(false);
  const startRef = useRef({ x: 0, w: 0 });
  const liveRef = useRef<number | null>(null);
  liveRef.current = liveWidth;

  const clamp = useCallback(
    (w: number) => Math.round(Math.min(max, Math.max(min, w))),
    [min, max],
  );

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* synthetic / detached pointer — fall back to window listeners */
      }
      startRef.current = { x: e.clientX, w: liveRef.current ?? width };
      setResizing(true);
    },
    [width],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!resizing) return;
      const dx = e.clientX - startRef.current.x;
      // Right-docked panel: dragging the left edge leftwards widens it.
      const next = side === "right" ? startRef.current.w - dx : startRef.current.w + dx;
      setLiveWidth(clamp(next));
    },
    [resizing, side, clamp],
  );

  const onPointerUp = useCallback(() => {
    if (liveRef.current != null) setWidth(liveRef.current);
    setLiveWidth(null);
    setResizing(false);
  }, [setWidth]);

  const onDoubleClick = useCallback(() => {
    setWidth(defaultWidth);
    setLiveWidth(null);
  }, [setWidth, defaultWidth]);

  return {
    displayWidth: liveWidth ?? width,
    resizing,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onDoubleClick,
  };
}
