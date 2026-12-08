import { useEffect, useMemo, useState } from "react";
import { useI18n, type MessageKey } from "../i18n";
import {
  createMatcher,
  displayBinding,
  eventToBinding,
  findConflict,
  normalizeBinding,
} from "../app/keymap";
import { ACTION_SPECS } from "../app/action-specs";
import { confirmDlg } from "../lib/dialogs";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";

/** Shortcut list inside the Settings modal. */
export function ShortcutsSettings() {
  const settings = useSettings((s) => s.settings);
  const setSetting = useSettings((s) => s.setSetting);
  const showToast = useUi((s) => s.showToast);
  const { t } = useI18n();
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const overrides = settings.keymapOverrides ?? {};
  const matcher = useMemo(() => createMatcher(overrides), [overrides]);

  // Capture keystrokes while recording
  useEffect(() => {
    if (!recordingId) return;
    const onKey = async (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingId(null);
        return;
      }
      // Require at least one modifier for letter/digit keys (avoid eating typing)
      const binding = eventToBinding(e);
      const hasMod = /Mod|Ctrl|Alt/.test(binding);
      const isFn = /^F\d/.test(binding);
      if (!hasMod && !isFn) {
        showToast(t("shortcuts.needModifier"));
        return;
      }
      const conflict = findConflict(binding, recordingId, overrides);
      if (conflict) {
        const ok = await confirmDlg(
          t("shortcuts.conflict", {
            key: displayBinding(binding),
            label: t(conflict.label as MessageKey),
          }),
        );
        if (!ok) return;
        // clear the other action's binding
        setSetting("keymapOverrides", {
          ...overrides,
          [conflict.id]: null,
          [recordingId]: normalizeBinding(binding),
        });
        setRecordingId(null);
        showToast(t("shortcuts.updated"));
        return;
      }
      setSetting("keymapOverrides", {
        ...overrides,
        [recordingId]: normalizeBinding(binding),
      });
      setRecordingId(null);
      showToast(t("toast.keyUpdated"));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recordingId, overrides, setSetting, showToast, t]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, typeof ACTION_SPECS>();
    for (const spec of ACTION_SPECS) {
      if (
        q &&
        !t(spec.label).toLowerCase().includes(q) &&
        !spec.id.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = map.get(spec.group) ?? [];
      list.push(spec);
      map.set(spec.group, list);
    }
    return [...map.entries()];
  }, [query, t]);

  const resetAll = () => {
    setSetting("keymapOverrides", {});
    showToast(t("toast.keysResetAll"));
  };

  const resetOne = (id: string) => {
    const next = { ...overrides };
    delete next[id];
    setSetting("keymapOverrides", next);
    showToast(t("toast.keyReset"));
  };

  return (
    <div className="shortcuts-settings">
      <div className="shortcuts-toolbar">
        <input
          className="find-input"
          placeholder={t("shortcuts.search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="ghost-btn" onClick={resetAll}>
          {t("shortcuts.resetAll")}
        </button>
      </div>

      {recordingId && (
        <div className="record-banner">{t("shortcuts.recordBanner")}</div>
      )}

      {groups.map(([group, specs]) => (
        <section key={group} className="settings-section">
          <h3>{t(group as MessageKey)}</h3>
          {specs.map((spec) => {
            const current = matcher.bindingFor(spec.id);
            const changed = spec.id in overrides;
            return (
              <div key={spec.id} className="shortcut-row">
                <span className="shortcut-label">{t(spec.label)}</span>
                <button
                  type="button"
                  className={`shortcut-key${recordingId === spec.id ? " is-recording" : ""}`}
                  title={t("shortcuts.clickToEdit")}
                  onClick={() => {
                    if (recordingId === spec.id) {
                      setRecordingId(null);
                      return;
                    }
                    setRecordingId(spec.id);
                  }}
                >
                  {recordingId === spec.id
                    ? t("shortcuts.recording")
                    : displayBinding(current) || t("shortcuts.unbound")}
                </button>
                <button
                  type="button"
                  className="ghost-btn shortcut-reset"
                  title={t("shortcuts.resetHint")}
                  disabled={!changed}
                  onClick={() => resetOne(spec.id)}
                >
                  {t("shortcuts.resetOne")}
                </button>
              </div>
            );
          })}
        </section>
      ))}

      <p className="about-text">{t("shortcuts.tip")}</p>
    </div>
  );
}
