import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { ThemeMode } from "../types";

export function SettingsPanel() {
  const open = useUi((s) => s.settingsOpen);
  const setOpen = useUi((s) => s.setSettingsOpen);
  const { settings, ai, setSetting, setAiConfig, resolvedTheme } = useSettings();

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>设置</h2>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <section className="settings-section">
            <h3>外观</h3>
            <label className="field">
              <span>主题</span>
              <select
                value={settings.theme}
                onChange={(e) => setSetting("theme", e.target.value as ThemeMode)}
              >
                <option value="system">跟随系统（当前 {resolvedTheme}）</option>
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </select>
            </label>
            <label className="field">
              <span>正文字号 {settings.fontSize}px</span>
              <input
                type="range"
                min={14}
                max={24}
                value={settings.fontSize}
                onChange={(e) => setSetting("fontSize", Number(e.target.value))}
              />
            </label>
            <label className="field">
              <span>行高 {settings.lineHeight}</span>
              <input
                type="range"
                min={1.5}
                max={2.2}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => setSetting("lineHeight", Number(e.target.value))}
              />
            </label>
            <label className="field">
              <span>自定义 CSS</span>
              <textarea
                rows={4}
                value={settings.customCss}
                placeholder=".mint-prose { font-family: 'Source Han Serif SC', serif; }"
                onChange={(e) => setSetting("customCss", e.target.value)}
              />
            </label>
          </section>

          <section className="settings-section">
            <h3>编辑器</h3>
            <label className="field checkbox">
              <input
                type="checkbox"
                checked={settings.autoSave}
                onChange={(e) => setSetting("autoSave", e.target.checked)}
              />
              <span>自动保存</span>
            </label>
            <label className="field checkbox">
              <input
                type="checkbox"
                checked={settings.spellcheck}
                onChange={(e) => setSetting("spellcheck", e.target.checked)}
              />
              <span>拼写检查</span>
            </label>
          </section>

          <section className="settings-section">
            <h3>AI（OpenAI 兼容）</h3>
            <label className="field">
              <span>Base URL</span>
              <input
                value={ai.baseUrl}
                onChange={(e) => setAiConfig({ baseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
              />
            </label>
            <label className="field">
              <span>API Key</span>
              <input
                type="password"
                value={ai.apiKey}
                onChange={(e) => setAiConfig({ apiKey: e.target.value })}
                placeholder="sk-..."
              />
            </label>
            <label className="field">
              <span>模型</span>
              <input
                value={ai.model}
                onChange={(e) => setAiConfig({ model: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Temperature {ai.temperature}</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={ai.temperature}
                onChange={(e) =>
                  setAiConfig({ temperature: Number(e.target.value) })
                }
              />
            </label>
            <label className="field">
              <span>Max Tokens</span>
              <input
                type="number"
                value={ai.maxTokens}
                onChange={(e) =>
                  setAiConfig({ maxTokens: Number(e.target.value) })
                }
              />
            </label>
          </section>

          <section className="settings-section">
            <h3>关于</h3>
            <p className="about-text">
              MintMD 0.1.0 — 免费、美观、AI 驱动的 Markdown 编辑器。
              <br />
              Tauri 2 · React · TipTap
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
