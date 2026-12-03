import { useEffect, useMemo, useState } from "react";
import {
  createMatcher,
  displayBinding,
  eventToBinding,
  findConflict,
  normalizeBinding,
} from "../app/keymap";
import { ACTION_SPECS } from "../app/action-specs";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";

/** Shortcut list inside the Settings modal. */
export function ShortcutsSettings() {
  const settings = useSettings((s) => s.settings);
  const setSetting = useSettings((s) => s.setSetting);
  const showToast = useUi((s) => s.showToast);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const overrides = settings.keymapOverrides ?? {};
  const matcher = useMemo(() => createMatcher(overrides), [overrides]);

  // Capture keystrokes while recording
  useEffect(() => {
    if (!recordingId) return;
    const onKey = (e: KeyboardEvent) => {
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
        showToast("请带上修饰键（⌘ / Ctrl / Alt）或使用功能键 F1–F12");
        return;
      }
      const conflict = findConflict(binding, recordingId, overrides);
      if (conflict) {
        const ok = window.confirm(
          `${displayBinding(binding)} 已分配给「${conflict.label}」，要覆盖吗？`,
        );
        if (!ok) return;
        // clear the other action's binding
        setSetting("keymapOverrides", {
          ...overrides,
          [conflict.id]: null,
          [recordingId]: normalizeBinding(binding),
        });
        setRecordingId(null);
        showToast("快捷键已更新");
        return;
      }
      setSetting("keymapOverrides", {
        ...overrides,
        [recordingId]: normalizeBinding(binding),
      });
      setRecordingId(null);
      showToast("快捷键已更新");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recordingId, overrides, setSetting, showToast]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, typeof ACTION_SPECS>();
    for (const spec of ACTION_SPECS) {
      if (
        q &&
        !spec.label.toLowerCase().includes(q) &&
        !spec.id.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = map.get(spec.group) ?? [];
      list.push(spec);
      map.set(spec.group, list);
    }
    return [...map.entries()];
  }, [query]);

  const resetAll = () => {
    setSetting("keymapOverrides", {});
    showToast("已恢复默认快捷键");
  };

  const resetOne = (id: string) => {
    const next = { ...overrides };
    delete next[id];
    setSetting("keymapOverrides", next);
    showToast("已恢复默认");
  };

  return (
    <div className="shortcuts-settings">
      <div className="shortcuts-toolbar">
        <input
          className="find-input"
          placeholder="搜索快捷键…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="ghost-btn" onClick={resetAll}>
          恢复全部默认
        </button>
      </div>

      {recordingId && (
        <div className="record-banner">
          请按下新的组合键…（Esc 取消，Backspace 清除绑定）
        </div>
      )}

      {groups.map(([group, specs]) => (
        <section key={group} className="settings-section">
          <h3>{group}</h3>
          {specs.map((spec) => {
            const current = matcher.bindingFor(spec.id);
            const changed = spec.id in overrides;
            return (
              <div key={spec.id} className="shortcut-row">
                <span className="shortcut-label">{spec.label}</span>
                <button
                  type="button"
                  className={`shortcut-key${recordingId === spec.id ? " is-recording" : ""}`}
                  title="点击修改"
                  onClick={() => {
                    if (recordingId === spec.id) {
                      setRecordingId(null);
                      return;
                    }
                    setRecordingId(spec.id);
                  }}
                >
                  {recordingId === spec.id
                    ? "按下组合键…"
                    : displayBinding(current) || "未绑定"}
                </button>
                <button
                  type="button"
                  className="ghost-btn shortcut-reset"
                  title="恢复默认"
                  disabled={!changed}
                  onClick={() => resetOne(spec.id)}
                >
                  重置
                </button>
              </div>
            );
          })}
        </section>
      ))}

      <p className="about-text">
        提示：点击右侧按键框后按下新组合即可改键；Backspace 可清除绑定。
      </p>
    </div>
  );
}
