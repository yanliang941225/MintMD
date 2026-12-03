import { ViewMode } from "../types";

const MODES: { id: ViewMode; label: string; hint: string }[] = [
  { id: "write", label: "写作", hint: "所见即所得（⌘⇧E）" },
  { id: "source", label: "源码", hint: "纯 Markdown 源码（⌘⇧P）" },
  { id: "split", label: "分栏", hint: "源码 + 实时预览（⌘⇧\\）" },
];

export interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  compact?: boolean;
}

/** Segmented control for 写作 / 源码 / 分栏. */
export function ViewModeSwitch({ value, onChange, compact }: ViewModeSwitchProps) {
  return (
    <div
      className={`view-mode-switch${compact ? " is-compact" : ""}`}
      role="tablist"
      aria-label="编辑视图"
    >
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="tab"
          aria-selected={value === m.id}
          className={`view-mode-btn${value === m.id ? " is-active" : ""}`}
          title={m.hint}
          onClick={() => onChange(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
