import { useMemo, useState } from "react";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import {
  DEFAULT_MODEL_PROFILES,
  type LlmProtocol,
  type ModelProfile,
  type PermissionMode,
} from "../types";
import { ShortcutsSettings } from "./ShortcutsSettings";
import { protocolLabel, testProfile } from "../ai/providers";
import { clearSessionGrants } from "../ai/permissions";
import { maskKey } from "../lib/secrets";
import { HOST_PROVIDERS, getHostProvider } from "../hosts/registry";
import { saveHostSecrets } from "../stores/settings";
import { Icon } from "../ui/Icon";

type CategoryId =
  | "general"
  | "appearance"
  | "editor"
  | "shortcuts"
  | "models"
  | "permissions"
  | "images"
  | "about";

const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "general", label: "通用" },
  { id: "appearance", label: "外观" },
  { id: "editor", label: "编辑器" },
  { id: "shortcuts", label: "快捷键" },
  { id: "models", label: "AI 模型" },
  { id: "permissions", label: "AI 权限" },
  { id: "images", label: "图片存储" },
  { id: "about", label: "关于" },
];

function Field(props: {
  label: string;
  children: React.ReactNode;
  checkbox?: boolean;
}) {
  return (
    <label className={`field${props.checkbox ? " checkbox" : ""}`}>
      {!props.checkbox && <span>{props.label}</span>}
      {props.checkbox ? (
        <>
          {props.children}
          <span>{props.label}</span>
        </>
      ) : (
        props.children
      )}
    </label>
  );
}

/* ============================ Models ============================ */

function ModelEditor({
  profile,
  onChange,
  onRemove,
  onTest,
  onSaveKey,
  onClearKey,
}: {
  profile: ModelProfile;
  onChange: (patch: Partial<ModelProfile>) => void;
  onRemove: () => void;
  onTest: () => void;
  onSaveKey: (value: string) => void;
  onClearKey: () => void;
}) {
  const [keyDraft, setKeyDraft] = useState("");
  return (
    <div className="model-card">
      <div className="model-card-head">
        <input
          className="model-name"
          value={profile.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="配置名称"
        />
        <select
          value={profile.protocol}
          onChange={(e) => {
            const protocol = e.target.value as LlmProtocol;
            onChange({
              protocol,
              baseUrl:
                protocol === "anthropic"
                  ? "https://api.anthropic.com"
                  : "https://api.openai.com/v1",
            });
          }}
        >
          <option value="openai">{protocolLabel("openai")}</option>
          <option value="anthropic">{protocolLabel("anthropic")}</option>
        </select>
        <button type="button" className="ghost-btn" onClick={onTest}>
          测试连接
        </button>
        <button type="button" className="ghost-btn" onClick={onRemove}>
          删除
        </button>
      </div>
      <div className="model-card-grid">
        <Field label="Base URL">
          <input
            value={profile.baseUrl}
            onChange={(e) => onChange({ baseUrl: e.target.value })}
            placeholder="https://api.openai.com/v1"
          />
        </Field>
        <Field label="API Key（存系统钥匙串，不落盘明文）">
          <div className="key-row">
            {profile.hasKey ? (
              <>
                <span className="key-mask" title="完整 Key 不会显示">
                  已保存 {maskKey(profile.apiKey || "••••")}
                </span>
                <button type="button" className="ghost-btn" onClick={onClearKey}>
                  清除
                </button>
              </>
            ) : (
              <>
                <input
                  type="password"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder="sk-… / sk-ant-…"
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={!keyDraft.trim()}
                  onClick={() => {
                    onSaveKey(keyDraft.trim());
                    setKeyDraft("");
                  }}
                >
                  保存 Key
                </button>
              </>
            )}
          </div>
        </Field>
        <Field label="模型 ID">
          <input
            value={profile.model}
            onChange={(e) => onChange({ model: e.target.value })}
            placeholder="gpt-4o / claude-sonnet-4-…"
          />
        </Field>
        <Field label={`Temperature ${profile.temperature}`}>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={profile.temperature}
            onChange={(e) => onChange({ temperature: Number(e.target.value) })}
          />
        </Field>
        <Field label="Max Tokens">
          <input
            type="number"
            value={profile.maxTokens}
            onChange={(e) => onChange({ maxTokens: Number(e.target.value) })}
          />
        </Field>
        <Field label="支持视觉（多模态）" checkbox>
          <input
            type="checkbox"
            checked={profile.supportsVision}
            onChange={(e) => onChange({ supportsVision: e.target.checked })}
          />
        </Field>
      </div>
    </div>
  );
}

function ModelsSection() {
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const setProfileKey = useSettings((s) => s.setProfileKey);
  const clearProfileKey = useSettings((s) => s.clearProfileKey);
  const showToast = useUi((s) => s.showToast);
  const [busyId, setBusyId] = useState<string | null>(null);

  const updateProfile = (id: string, patch: Partial<ModelProfile>) => {
    setAi({
      profiles: ai.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  return (
    <>
      <div className="field">
        <span>当前使用</span>
        <select
          value={ai.activeProfileId}
          onChange={(e) => setAi({ activeProfileId: e.target.value })}
        >
          {ai.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}（{protocolLabel(p.protocol)} · {p.model || "未填模型"}）
            </option>
          ))}
        </select>
      </div>

      {ai.profiles.map((p) => (
        <ModelEditor
          key={p.id}
          profile={p}
          onChange={(patch) => updateProfile(p.id, patch)}
          onRemove={() => {
            if (ai.profiles.length <= 1) {
              showToast("至少保留一个模型配置");
              return;
            }
            setAi({
              profiles: ai.profiles.filter((x) => x.id !== p.id),
              activeProfileId:
                ai.activeProfileId === p.id
                  ? ai.profiles.filter((x) => x.id !== p.id)[0].id
                  : ai.activeProfileId,
            });
          }}
          onTest={() => {
            setBusyId(p.id);
            void testProfile(p)
              .then((r) => showToast(`连接成功：${r.slice(0, 40)}`))
              .catch((e) => showToast(`连接失败：${e}`))
              .finally(() => setBusyId(null));
          }}
          onSaveKey={(v) => {
            void setProfileKey(p.id, v).then(() => showToast("API Key 已存入系统钥匙串"));
          }}
          onClearKey={() => {
            void clearProfileKey(p.id).then(() => showToast("API Key 已清除"));
          }}
        />
      ))}
      {busyId && <p className="about-text">正在测试连接…</p>}

      <button
        type="button"
        className="primary-btn"
        onClick={() => {
          const template = DEFAULT_MODEL_PROFILES[0];
          const id = `profile-${Date.now().toString(36)}`;
          setAi({
            profiles: [
              ...ai.profiles,
              {
              ...template,
              id,
              name: `模型 ${ai.profiles.length + 1}`,
              apiKey: "",
              hasKey: false,
              apiKeyLast4: "",
            },
            ],
          });
        }}
      >
        + 添加模型配置
      </button>

      <label className="field checkbox" style={{ marginTop: 16 }}>
        <input
          type="checkbox"
          checked={ai.agentMode}
          onChange={(e) => setAi({ agentMode: e.target.checked })}
        />
        <span>启用 Agent 模式（允许 AI 使用工具：改文档 / 读写文件 / 执行命令）</span>
      </label>
    </>
  );
}

/* ========================= Permissions ========================= */

function PermissionSelect(props: {
  label: string;
  value: PermissionMode;
  onChange: (v: PermissionMode) => void;
  hint?: string;
}) {
  return (
    <Field label={props.label}>
      <select
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as PermissionMode)}
      >
        <option value="allow">始终允许</option>
        <option value="ask">询问我</option>
        <option value="deny">禁止</option>
      </select>
      {props.hint ? <small className="field-hint">{props.hint}</small> : null}
    </Field>
  );
}

function PermissionsSection() {
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const showToast = useUi((s) => s.showToast);
  const perms = ai.permissions;

  const patch = (p: Partial<typeof perms>) =>
    setAi({ permissions: { ...perms, ...p } });

  return (
    <>
      <p className="about-text">
        Agent 使用工具前按下列规则检查：<b>始终允许</b> 直接执行 ·{" "}
        <b>询问我</b> 弹窗确认 · <b>禁止</b> 直接拒绝。会话中的「总是允许」会覆盖
        「询问我」。
      </p>
      <PermissionSelect
        label="修改当前文档"
        value={perms.editDocument}
        onChange={(v) => patch({ editDocument: v })}
        hint="AI 编辑正在打开的 Markdown"
      />
      <PermissionSelect
        label="读取 / 列出文件"
        value={perms.readFiles}
        onChange={(v) => patch({ readFiles: v })}
      />
      <PermissionSelect
        label="写入 / 创建文件"
        value={perms.writeFiles}
        onChange={(v) => patch({ writeFiles: v })}
        hint="白名单路径可自动放行"
      />
      <PermissionSelect
        label="执行命令"
        value={perms.runCommand}
        onChange={(v) => patch({ runCommand: v })}
        hint="高风险，默认建议「询问我」"
      />

      <Field label="命令白名单（每行一条正则）">
        <textarea
          rows={4}
          value={perms.commandAllowlist.join("\n")}
          onChange={(e) =>
            patch({ commandAllowlist: e.target.value.split("\n").filter(Boolean) })
          }
          placeholder="^ls\b&#10;^cat\b"
        />
      </Field>
      <Field label="路径白名单（glob，每行一条）">
        <textarea
          rows={3}
          value={perms.pathAllowlist.join("\n")}
          onChange={(e) =>
            patch({ pathAllowlist: e.target.value.split("\n").filter(Boolean) })
          }
          placeholder="**/*.assets/**"
        />
      </Field>

      <button
        type="button"
        className="ghost-btn"
        onClick={() => {
          clearSessionGrants();
          showToast("已清除本次会话的「总是允许」");
        }}
      >
        清除本会话「总是允许」
      </button>
    </>
  );
}

/* ========================= Image hosts ========================= */

function ImageHostSection() {
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const showToast = useUi((s) => s.showToast);
  const [secretDraft, setSecretDraft] = useState<Record<string, string>>({});
  const host = ai.imageHost;
  const activeId = host.active;
  const provider = getHostProvider(activeId);
  const cfg = host.configs[activeId] ?? {};

  const setConfig = (patch: Record<string, string | number | boolean>) => {
    setAi({
      imageHost: {
        ...host,
        configs: { ...host.configs, [activeId]: { ...cfg, ...patch } },
      },
    });
  };

  return (
    <>
      <p className="about-text">
        粘贴 / 拖拽 / 工具栏插入的图片会按下方选择的通道保存。本地目录最稳，图床便于分享。
      </p>

      <Field label="存储通道">
        <select
          value={activeId}
          onChange={(e) =>
            setAi({ imageHost: { ...host, active: e.target.value } })
          }
        >
          {HOST_PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <small className="field-hint">{provider?.description}</small>
      </Field>

      {provider && provider.fields.length > 0 && (
        <div className="model-card">
          <div className="model-card-grid">
            {provider.fields.map((f) => {
              const isSecret = !!f.secret;
              const value = isSecret
                ? ""
                : (cfg[f.key] ?? (f.type === "checkbox" ? false : ""));
              return (
                <Field key={f.key} label={f.label} checkbox={f.type === "checkbox"}>
                  {f.type === "checkbox" ? (
                    <input
                      type="checkbox"
                      checked={Boolean(cfg[f.key])}
                      onChange={(e) => setConfig({ [f.key]: e.target.checked })}
                    />
                  ) : isSecret ? (
                    <div className="key-row">
                      <input
                        type="password"
                        placeholder={f.placeholder || "保存后仅显示尾号"}
                        value={secretDraft[f.key] ?? ""}
                        autoComplete="off"
                        onChange={(e) =>
                          setSecretDraft({ ...secretDraft, [f.key]: e.target.value })
                        }
                      />
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => {
                          void (async () => {
                            const v = (secretDraft[f.key] ?? "").trim();
                            if (!v) return;
                            await saveHostSecrets(activeId, { [f.key]: v });
                            setSecretDraft({ ...secretDraft, [f.key]: "" });
                            showToast("已存入系统钥匙串");
                          })();
                        }}
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => {
                          void (async () => {
                            await saveHostSecrets(activeId, { [f.key]: "" });
                            showToast("已清除");
                          })();
                        }}
                      >
                        清除
                      </button>
                    </div>
                  ) : (
                    <input
                      type={f.type === "number" ? "number" : f.type === "password" ? "password" : "text"}
                      value={String(value)}
                      placeholder={f.placeholder}
                      onChange={(e) =>
                        setConfig({
                          [f.key]:
                            f.type === "number"
                              ? Number(e.target.value)
                              : e.target.value,
                        })
                      }
                    />
                  )}
                  {f.help ? <small className="field-hint">{f.help}</small> : null}
                </Field>
              );
            })}
          </div>

          {activeId !== "local" && (
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                void (async () => {
                  try {
                    const { getHostProvider: gp } = await import("../hosts/registry");
                    const { loadHostSecrets: ls } = await import("../stores/settings");
                    const prov = gp(activeId);
                    if (!prov) return;
                    const secrets = await ls(activeId);
                    const bytes = new Uint8Array([
                      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
                    ]);
                    await prov.upload(
                      {
                        bytes,
                        filename: "mintmd-test.png",
                        mimeType: "image/png",
                      },
                      cfg,
                      secrets,
                    );
                    showToast("测试上传成功（16 字节占位图）");
                  } catch (e) {
                    showToast(`测试上传失败：${e}`);
                  }
                })();
              }}
            >
              测试上传
            </button>
          )}
        </div>
      )}
    </>
  );
}

/* ============================ Shell ============================ */

export function SettingsPage() {
  const open = useUi((s) => s.settingsOpen);
  const setOpen = useUi((s) => s.setSettingsOpen);
  const { settings, setSetting, resolvedTheme, setTheme } = useSettings();
  const [cat, setCat] = useState<CategoryId>("general");

  const body = useMemo(() => {
    switch (cat) {
      case "general":
        return (
          <>
            <Field label="自动保存" checkbox>
              <input
                type="checkbox"
                checked={settings.autoSave}
                onChange={(e) => setSetting("autoSave", e.target.checked)}
              />
            </Field>
            <Field label="拼写检查" checkbox>
              <input
                type="checkbox"
                checked={settings.spellcheck}
                onChange={(e) => setSetting("spellcheck", e.target.checked)}
              />
            </Field>
            <Field label="启动时恢复上次视图模式" checkbox>
              <input type="checkbox" checked readOnly />
            </Field>
          </>
        );
      case "appearance":
        return (
          <>
            <Field label="主题">
              <select
                value={settings.theme}
                onChange={(e) => setTheme(e.target.value as never)}
              >
                <option value="system">跟随系统（当前 {resolvedTheme}）</option>
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </select>
            </Field>
            <Field label={`正文字号 ${settings.fontSize}px`}>
              <input
                type="range"
                min={14}
                max={24}
                value={settings.fontSize}
                onChange={(e) => setSetting("fontSize", Number(e.target.value))}
              />
            </Field>
            <Field label={`行高 ${settings.lineHeight}`}>
              <input
                type="range"
                min={1.5}
                max={2.2}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => setSetting("lineHeight", Number(e.target.value))}
              />
            </Field>
            <Field label="自定义 CSS">
              <textarea
                rows={5}
                value={settings.customCss}
                onChange={(e) => setSetting("customCss", e.target.value)}
                placeholder=".mint-prose { font-family: 'Source Han Serif SC', serif; }"
              />
            </Field>
          </>
        );
      case "editor":
        return (
          <>
            <Field label="专注模式" checkbox>
              <input
                type="checkbox"
                checked={settings.focusMode}
                onChange={(e) => setSetting("focusMode", e.target.checked)}
              />
            </Field>
            <Field label="打字机模式" checkbox>
              <input
                type="checkbox"
                checked={settings.typewriterMode}
                onChange={(e) => setSetting("typewriterMode", e.target.checked)}
              />
            </Field>
            <Field label="默认显示工具栏" checkbox>
              <input
                type="checkbox"
                checked={settings.toolbarVisible}
                onChange={(e) => setSetting("toolbarVisible", e.target.checked)}
              />
            </Field>
          </>
        );
      case "shortcuts":
        return <ShortcutsSettings />;
      case "models":
        return <ModelsSection />;
      case "permissions":
        return <PermissionsSection />;
      case "images":
        return <ImageHostSection />;
      case "about":
        return (
          <p className="about-text">
            MintMD 0.1.0 — 免费、美观、AI 驱动的 Markdown 编辑器。
            <br />
            Tauri 2 · React · TipTap
          </p>
        );
    }
  }, [cat, settings, setSetting, resolvedTheme, setTheme]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div
        className="modal settings-page"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-nav">
          <div className="settings-nav-title">设置</div>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`settings-nav-item${cat === c.id ? " is-active" : ""}`}
              onClick={() => setCat(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="settings-main">
          <div className="settings-main-head">
            <h2>{CATEGORIES.find((c) => c.id === cat)?.label}</h2>
            <button
              type="button"
              className="icon-btn"
              title="关闭设置"
              aria-label="关闭"
              onClick={() => setOpen(false)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="settings-main-body">{body}</div>
        </div>
      </div>
    </div>
  );
}
