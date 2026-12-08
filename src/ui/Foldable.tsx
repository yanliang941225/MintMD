import { useEffect, useRef, useState, type ReactNode } from "react";

export interface FoldableProps {
  children: ReactNode;
  /** Collapsed preview height in px (approx. lines × line-height). */
  collapsedHeight?: number;
  className?: string;
  expandLabel: string;
  collapseLabel: string;
  /** Skip the toggle (e.g. while streaming). */
  disabled?: boolean;
}

/**
 * Clamps a tall block with a fade and a show/hide toggle.
 * Measures itself so short content never gets a useless button.
 */
export function Foldable({
  children,
  collapsedHeight = 120,
  className,
  expandLabel,
  collapseLabel,
  disabled,
}: FoldableProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled) {
      setOverflowing(false);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflowing(el.scrollHeight > collapsedHeight + 4);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
    // Deliberately NOT depending on children: during streaming every token
    // re-renders the list, and re-creating the observer forced a synchronous
    // reflow on every message. The ResizeObserver already fires on growth.
  }, [collapsedHeight, disabled]);

  const showToggle = !disabled && overflowing;

  return (
    <div
      className={`foldable${open ? " is-open" : ""}${showToggle ? " is-foldable" : ""}${
        className ? ` ${className}` : ""
      }`}
    >
      <div
        ref={ref}
        className={`foldable-clip${className ? ` ${className}` : ""}`}
        style={
          showToggle
            ? { maxHeight: open ? "60vh" : collapsedHeight }
            : undefined
        }
      >
        {children}
      </div>
      {showToggle && (
        <button
          type="button"
          className="foldable-toggle"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? collapseLabel : expandLabel}
        </button>
      )}
    </div>
  );
}
