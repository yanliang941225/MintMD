import { useI18n, type MessageKey } from "../i18n";
import { ViewMode } from "../types";

const MODES: { id: ViewMode; label: MessageKey; hint: MessageKey; shortcut: string }[] = [
  { id: "read", label: "mode.read", hint: "mode.readHint", shortcut: "⌘⇧R" },
  { id: "write", label: "mode.write", hint: "mode.writeHint", shortcut: "⌘⇧E" },
  { id: "source", label: "mode.source", hint: "mode.sourceHint", shortcut: "⌘⇧P" },
  { id: "split", label: "mode.split", hint: "mode.splitHint", shortcut: "⌘⇧\\" },
];

export interface ViewModeSwitchProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  compact?: boolean;
}

/** Segmented control for 阅读 / 写作 / 源码 / 分栏. */
export function ViewModeSwitch({ value, onChange, compact }: ViewModeSwitchProps) {
  const { t } = useI18n();
  return (
    <div
      className={`view-mode-switch${compact ? " is-compact" : ""}`}
      role="tablist"
      aria-label={t("mode.title")}
    >
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          role="tab"
          aria-selected={value === m.id}
          className={`view-mode-btn${value === m.id ? " is-active" : ""}`}
          title={t(m.hint, { shortcut: m.shortcut })}
          onClick={() => onChange(m.id)}
        >
          {t(m.label)}
        </button>
      ))}
    </div>
  );
}
