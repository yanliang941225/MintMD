import { useEffect, useMemo, useState } from "react";
import {
  detectLocale,
  LOCALES,
  useI18n,
  type LocaleId,
  type MessageKey,
} from "../i18n";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { DEFAULT_GITHUB_REPO } from "../lib/updater";
import {
  MODEL_TEMPLATES,
  WRITING_STYLES,
  activeModelOf,
  type LlmProtocol,
  type ModelEntry,
  type ModelProfile,
  type PermissionMode,
  type SkillConfig,
} from "../types";
import { McpEditor, SkillEditor } from "./ExtensionEditors";
import { ShortcutsSettings } from "./ShortcutsSettings";
import { UpdateSection } from "./UpdateSection";
import { listModels, testProfile } from "../ai/providers";
import { clearSessionGrants } from "../ai/permissions";
import {
  RECOMMENDED_MCP,
  BUILTIN_SKILLS,
  type McpServerConfig,
} from "../types";
import { mcpConnect, mcpDisconnect, mcpListTools } from "../ai/mcp";
import { maskKey } from "../lib/secrets";
import { confirmDlg } from "../lib/dialogs";
import { clearAllVersions } from "../lib/versions";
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
  | "extensions"
  | "update"
  | "about";

const CATEGORIES: { id: CategoryId; label: MessageKey }[] = [
  { id: "general", label: "settings.general" },
  { id: "appearance", label: "settings.appearance" },
  { id: "editor", label: "settings.editor" },
  { id: "shortcuts", label: "settings.shortcuts" },
  { id: "models", label: "settings.models" },
  { id: "permissions", label: "settings.permissions" },
  { id: "images", label: "settings.images" },
  { id: "extensions", label: "settings.extensions" },
  { id: "update", label: "settings.update" },
  { id: "about", label: "settings.about" },
];

function Field(props: {
  label: string;
  children: React.ReactNode;
  checkbox?: boolean;
  /** Span the full grid row (wide controls like the model list). */
  full?: boolean;
}) {
  return (
    <label
      className={`field${props.checkbox ? " checkbox" : ""}${props.full ? " field-full" : ""}`}
    >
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
  onFetchModels,
}: {
  profile: ModelProfile;
  onChange: (patch: Partial<ModelProfile>) => void;
  onRemove: () => void;
  onTest: () => void;
  onSaveKey: (value: string) => void;
  onClearKey: () => void;
  onFetchModels: () => void;
}) {
  const { t } = useI18n();
  const [keyDraft, setKeyDraft] = useState("");
  return (
    <div className="model-card">
      <div className="model-card-head">
        <input
          className="model-name"
          value={profile.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder={t("models.profileName")}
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
          <option value="openai">{t("models.openai")}</option>
          <option value="anthropic">{t("models.anthropic")}</option>
        </select>
        <button type="button" className="ghost-btn" onClick={onTest}>
          {t("models.testConn")}
        </button>
        <button type="button" className="ghost-btn" onClick={onRemove}>
          {t("models.remove")}
        </button>
      </div>
      <div className="model-card-grid">
        <Field label={t("models.baseUrl")}>
          <input
            value={profile.baseUrl}
            onChange={(e) => onChange({ baseUrl: e.target.value })}
            placeholder="https://api.openai.com/v1"
          />
        </Field>
        <Field label={t("models.apiKey")}>
          <div className="key-row">
            {profile.hasKey ? (
              <>
                <span className="key-mask" title={t("models.apiKeyHidden")}>
                  {t("models.apiKeySaved", {
                    mask: maskKey(profile.apiKey || "••••"),
                  })}
                </span>
                <button type="button" className="ghost-btn" onClick={onClearKey}>
                  {t("models.clearKey")}
                </button>
              </>
            ) : (
              <>
                <input
                  type="password"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder={t("models.apiKeyPlaceholder")}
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
                  {t("models.saveKey")}
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={!keyDraft}
                  onClick={() => setKeyDraft("")}
                >
                  {t("common.cancel")}
                </button>
              </>
            )}
          </div>
        </Field>
        <Field label={t("models.modelList")} full>
          <div className="model-list">
            {profile.models.map((m, i) => (
              <div key={m.id} className="model-row">
                <input
                  value={m.model}
                  placeholder="gpt-4o / claude-sonnet-4-…"
                  onChange={(e) => {
                    const models = profile.models.map((x, j) =>
                      j === i ? { ...x, model: e.target.value } : x,
                    );
                    onChange({ models });
                  }}
                />
                <input
                  className="model-label-input"
                  value={m.label ?? ""}
                  placeholder={t("models.labelOptional")}
                  onChange={(e) => {
                    const models = profile.models.map((x, j) =>
                      j === i ? { ...x, label: e.target.value || undefined } : x,
                    );
                    onChange({ models });
                  }}
                />
                <button
                  type="button"
                  className="icon-btn"
                  title={t("models.setDefault")}
                  aria-label={t("models.setDefault")}
                  disabled={profile.activeModelId === m.id}
                  onClick={() => onChange({ activeModelId: m.id })}
                >
                  <Icon name="target" size={13} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={t("models.removeModel")}
                  aria-label={t("models.removeModel")}
                  disabled={profile.models.length <= 1}
                  onClick={() => {
                    const models = profile.models.filter((_, j) => j !== i);
                    const activeModelId =
                      profile.activeModelId === m.id
                        ? models[0].id
                        : profile.activeModelId;
                    onChange({ models, activeModelId });
                  }}
                >
                  <Icon name="close" size={13} />
                </button>
              </div>
            ))}
            <div className="model-list-actions">
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  const entry: ModelEntry = {
                    id: `m-${Math.random().toString(36).slice(2, 8)}`,
                    model: "",
                  };
                  onChange({ models: [...profile.models, entry] });
                }}
              >
                {t("models.addModel")}
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={onFetchModels}
              >
                {t("models.fetchModels")}
              </button>
            </div>
          </div>
        </Field>
        <Field label={t("models.temperature", { value: profile.temperature })}>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={profile.temperature}
            onChange={(e) => onChange({ temperature: Number(e.target.value) })}
          />
        </Field>
        <Field label={t("models.maxTokens")}>
          <input
            type="number"
            value={profile.maxTokens}
            onChange={(e) => onChange({ maxTokens: Number(e.target.value) })}
          />
        </Field>
        <Field label={t("models.vision")} checkbox>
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
  const { t } = useI18n();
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
        <span>{t("models.current")}</span>
        <select
          className="select-nowrap"
          value={ai.activeProfileId}
          onChange={(e) => setAi({ activeProfileId: e.target.value })}
        >
          {ai.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {activeModelOf(p) || t("models.notSet")}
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
              showToast(t("toast.keepOneProfile"));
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
              .then((r) =>
                showToast(t("toast.testConnOk", { text: r.slice(0, 40) })),
              )
              .catch((e) =>
                showToast(t("toast.testConnFail", { error: String(e) })),
              )
              .finally(() => setBusyId(null));
          }}
          onSaveKey={(v) => {
            void setProfileKey(p.id, v).then(() =>
              showToast(t("toast.keySavedKeychain")),
            );
          }}
          onClearKey={() => {
            void clearProfileKey(p.id).then(() =>
              showToast(t("toast.keyCleared")),
            );
          }}
          onFetchModels={() => {
            setBusyId(p.id);
            void listModels(p)
              .then((ids) => {
                if (!ids.length) {
                  showToast(t("models.fetchEmpty"));
                  return;
                }
                const seen = new Set(p.models.map((m) => m.model));
                const added = ids
                  .filter((id) => !seen.has(id))
                  .map<ModelEntry>((id) => ({
                    id: `m-${Math.random().toString(36).slice(2, 8)}`,
                    model: id,
                  }));
                if (!added.length) {
                  showToast(t("models.fetchUpToDate"));
                  return;
                }
                updateProfile(p.id, { models: [...p.models, ...added] });
                showToast(t("models.fetchOk", { n: added.length }));
              })
              .catch((e) =>
                showToast(t("toast.testConnFail", { error: String(e) })),
              )
              .finally(() => setBusyId(null));
          }}
        />
      ))}
      {busyId && <p className="about-text">{t("toast.testing")}</p>}

      {ai.profiles.length === 0 ? (
        <>
          <p className="field-hint">{t("models.noneYet")}</p>
          <div className="model-template-grid">
            {MODEL_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="ext-card ext-catalog-item">
                <div className="ext-card-main">
                  <b>{tpl.name}</b>
                  <small className="field-hint">
                    {tpl.protocol === "anthropic"
                      ? t("models.anthropic")
                      : t("models.openai")}
                    {" · "}
                    {tpl.models.map((m) => m.model).join(" / ")}
                  </small>
                </div>
                <div className="ext-card-actions">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => {
                      const id = `profile-${Date.now().toString(36)}`;
                      setAi({
                        profiles: [
                          ...ai.profiles,
                          {
                            ...tpl,
                            id,
                            models: tpl.models.map((m) => ({ ...m })),
                          },
                        ],
                        activeProfileId: id,
                      });
                    }}
                  >
                    {t("models.useTemplate")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            const template = MODEL_TEMPLATES[0];
            const id = `profile-${Date.now().toString(36)}`;
            setAi({
              profiles: [
                ...ai.profiles,
                {
                  ...template,
                  id,
                  name: t("models.defaultName", { n: ai.profiles.length + 1 }),
                  models: template.models.map((m) => ({ ...m })),
                  apiKey: "",
                  hasKey: false,
                  apiKeyLast4: "",
                },
              ],
            });
          }}
        >
          {t("models.add")}
        </button>
      )}

      <label className="field checkbox" style={{ marginTop: 16 }}>
        <input
          type="checkbox"
          checked={ai.agentMode}
          onChange={(e) => setAi({ agentMode: e.target.checked })}
        />
        <span>{t("models.agentMode")}</span>
      </label>

      <div className="model-card" style={{ marginTop: 12 }}>
        <div className="model-card-head">
          <b>{t("queue.settings")}</b>
        </div>
        <label className="field checkbox">
          <input
            type="checkbox"
            checked={ai.chatQueue?.enabled !== false}
            onChange={(e) =>
              setAi({
                chatQueue: {
                  enabled: e.target.checked,
                  mode: ai.chatQueue?.mode ?? "insert",
                },
              })
            }
          />
          <span>{t("queue.enable")}</span>
        </label>
        <Field label={t("queue.defaultMode")}>
          <select
            value={ai.chatQueue?.mode ?? "insert"}
            onChange={(e) =>
              setAi({
                chatQueue: {
                  enabled: ai.chatQueue?.enabled ?? true,
                  mode: e.target.value as "chat" | "insert",
                },
              })
            }
          >
            <option value="chat">{t("ai.chatMode")}</option>
            <option value="insert">{t("ai.insertMode")}</option>
          </select>
          <small className="field-hint">{t("queue.modeHint")}</small>
        </Field>
      </div>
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
  const { t } = useI18n();
  return (
    <Field label={props.label}>
      <select
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as PermissionMode)}
      >
        <option value="allow">{t("perm.allow")}</option>
        <option value="ask">{t("perm.ask")}</option>
        <option value="deny">{t("perm.deny")}</option>
      </select>
      {props.hint ? <small className="field-hint">{props.hint}</small> : null}
    </Field>
  );
}

function PermissionsSection() {
  const { t } = useI18n();
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const showToast = useUi((s) => s.showToast);
  const perms = ai.permissions;

  const patch = (p: Partial<typeof perms>) =>
    setAi({ permissions: { ...perms, ...p } });

  return (
    <>
      <p className="about-text">
        {t("perm.intro")} {t("perm.introAllow")} {t("perm.introAsk")}{" "}
        {t("perm.introDeny")}
      </p>
      <PermissionSelect
        label={t("perm.editDocument")}
        value={perms.editDocument}
        onChange={(v) => patch({ editDocument: v })}
        hint={t("perm.editDocumentHint")}
      />
      <PermissionSelect
        label={t("perm.readFiles")}
        value={perms.readFiles}
        onChange={(v) => patch({ readFiles: v })}
      />
      <PermissionSelect
        label={t("perm.writeFiles")}
        value={perms.writeFiles}
        onChange={(v) => patch({ writeFiles: v })}
        hint={t("perm.writeFilesHint")}
      />
      <PermissionSelect
        label={t("perm.runCommand")}
        value={perms.runCommand}
        onChange={(v) => patch({ runCommand: v })}
        hint={t("perm.runCommandHint")}
      />

      <Field label={t("perm.commandAllowlist")}>
        <textarea
          rows={4}
          value={perms.commandAllowlist.join("\n")}
          onChange={(e) =>
            patch({ commandAllowlist: e.target.value.split("\n").filter(Boolean) })
          }
          placeholder="^ls\b&#10;^cat\b"
        />
      </Field>
      <Field label={t("perm.pathAllowlist")}>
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
          showToast(t("toast.sessionGrantsCleared"));
        }}
      >
        {t("perm.clearSession")}
      </button>
    </>
  );
}

/* ========================= Image hosts ========================= */

function ImageHostSection() {
  const { t } = useI18n();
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
      <p className="about-text">{t("imgHost.intro")}</p>

      <Field label={t("imgHost.channel")}>
        <select
          value={activeId}
          onChange={(e) =>
            setAi({ imageHost: { ...host, active: e.target.value } })
          }
        >
          {HOST_PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {t(p.name)}
            </option>
          ))}
        </select>
        <small className="field-hint">
          {provider ? t(provider.description) : null}
        </small>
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
                <Field
                  key={f.key}
                  label={t(f.label)}
                  checkbox={f.type === "checkbox"}
                >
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
                        placeholder={f.placeholder || t("imgHost.secretPlaceholder")}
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
                            showToast(t("toast.hostSecretSaved"));
                          })();
                        }}
                      >
                        {t("imgHost.save")}
                      </button>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => {
                          void (async () => {
                            await saveHostSecrets(activeId, { [f.key]: "" });
                            showToast(t("toast.hostSecretCleared"));
                          })();
                        }}
                      >
                        {t("imgHost.clear")}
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
                  {f.help ? (
                    <small className="field-hint">{t(f.help)}</small>
                  ) : null}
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
                    showToast(t("toast.testUploadOk"));
                  } catch (e) {
                    showToast(t("toast.testUploadFail", { error: String(e) }));
                  }
                })();
              }}
            >
              {t("imgHost.testUpload")}
            </button>
          )}
        </div>
      )}
    </>
  );
}

/* ========================= MCP / Skills ========================= */

function ExtensionsSection() {
  const { t } = useI18n();
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const showToast = useUi((s) => s.showToast);
  const [testing, setTesting] = useState<string | null>(null);
  const [editingServer, setEditingServer] = useState<McpServerConfig | null | "new">(null);
  const [editingSkill, setEditingSkill] = useState<SkillConfig | null | "new">(null);
  const ext = ai.extensions;

  const setServers = (mcpServers: McpServerConfig[]) =>
    setAi({ extensions: { ...ext, mcpServers } });

  /** MCP catalog entries not yet installed. */
  const mcpCatalog = RECOMMENDED_MCP.filter(
    (r) => !ext.mcpServers.some((s) => s.id === r.id),
  );

  const installMcp = (spec: McpServerConfig) => {
    setServers([...ext.mcpServers, { ...spec }]);
    showToast(t("ext.installedN", { n: 1 }));
  };

  const toggleServer = (id: string, on: boolean) => {
    if (!on) void mcpDisconnect(id).catch(() => undefined);
    setServers(ext.mcpServers.map((x) => (x.id === id ? { ...x, enabled: on } : x)));
    showToast(on ? t("ext.enabled") : t("ext.disabled"));
  };

  /**
   * Built-in skills ship with the app — they only need enable/disable.
   * Their toggle state lives in extensions.skills; anything there with an
   * unknown id is a user-authored skill (edit/delete).
   */
  const builtinIds = new Set(BUILTIN_SKILLS.map((s) => s.id));
  const skillState = new Map(ext.skills.map((s) => [s.id, s]));
  const customSkills = ext.skills.filter((s) => !builtinIds.has(s.id));

  const toggleSkill = (id: string, on: boolean) => {
    const known = skillState.get(id) ?? BUILTIN_SKILLS.find((b) => b.id === id);
    if (!known) return;
    const next = ext.skills.some((x) => x.id === id)
      ? ext.skills.map((x) => (x.id === id ? { ...x, enabled: on } : x))
      : [...ext.skills, { ...known, enabled: on }];
    setAi({ extensions: { ...ext, skills: next } });
    showToast(on ? t("ext.enabled") : t("ext.disabled"));
  };

  return (
    <>
      <p className="about-text">{t("ext.intro")}</p>

      {/* ── MCP servers ─────────────────────────────────────── */}
      <div className="ext-head">
        <h3>{t("ext.mcp")}</h3>
        <div className="ext-actions">
          <button
            type="button"
            className="primary-btn"
            onClick={() => setEditingServer("new")}
          >
            {t("ext.addServer")}
          </button>
        </div>
      </div>
      <p className="field-hint">{t("ext.mcpHint")}</p>

      {ext.mcpServers.length === 0 && (
        <p className="field-hint">{t("ext.noneInstalled")}</p>
      )}

      {ext.mcpServers.map((s) => (
        <div key={s.id} className={`ext-card${s.enabled ? "" : " is-off"}`}>
          <div className="ext-card-main">
            <label className="ext-toggle">
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={(e) => toggleServer(s.id, e.target.checked)}
              />
              <b>{s.name}</b>
              <span className={`ext-state${s.enabled ? " is-on" : ""}`}>
                {s.enabled ? t("ext.on") : t("ext.off")}
              </span>
            </label>
            {s.description && <small className="field-hint">{s.description}</small>}
            <code className="ext-cmd">
              {s.command} {s.args.join(" ")}
            </code>
          </div>
          <div className="ext-card-actions">
            <button
              type="button"
              className="ghost-btn"
              disabled={testing === s.id}
              onClick={() => {
                setTesting(s.id);
                void (async () => {
                  try {
                    await mcpConnect(s);
                    const tools = await mcpListTools(s.id);
                    showToast(t("ext.testOk", { n: tools.length }));
                  } catch (e) {
                    showToast(String(e));
                  } finally {
                    setTesting(null);
                  }
                })();
              }}
            >
              {testing === s.id ? t("ext.testing") : t("ext.test")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setEditingServer(s)}
            >
              {t("common.edit")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                void mcpDisconnect(s.id).catch(() => undefined);
                setServers(ext.mcpServers.filter((x) => x.id !== s.id));
              }}
            >
              {t("common.delete")}
            </button>
          </div>
        </div>
      ))}

      {mcpCatalog.length > 0 && (
        <>
          <div className="ext-subhead">{t("ext.catalog")}</div>
          <p className="field-hint">{t("ext.catalogHint")}</p>
          {mcpCatalog.map((s) => (
            <div key={s.id} className="ext-card ext-catalog-item">
              <div className="ext-card-main">
                <div className="ext-toggle">
                  <b>{s.name}</b>
                </div>
                <small className="field-hint">{s.description}</small>
                <code className="ext-cmd">
                  {s.command} {s.args.join(" ")}
                </code>
              </div>
              <div className="ext-card-actions">
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => installMcp(s)}
                >
                  {t("ext.install")}
                </button>
              </div>
            </div>
          ))}
        </>
      )}

      {/* ── Skills ──────────────────────────────────────────── */}
      <div className="ext-head">
        <h3>{t("ext.skills")}</h3>
        <div className="ext-actions">
          <button
            type="button"
            className="primary-btn"
            onClick={() => setEditingSkill("new")}
          >
            {t("ext.addSkill")}
          </button>
        </div>
      </div>
      <p className="field-hint">{t("ext.skillHint")}</p>

      {BUILTIN_SKILLS.map((b) => {
        const state = skillState.get(b.id);
        const on = state ? state.enabled : b.enabled;
        return (
          <div key={b.id} className={`ext-card${on ? "" : " is-off"}`}>
            <div className="ext-card-main">
              <label className="ext-toggle">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => toggleSkill(b.id, e.target.checked)}
                />
                <b>{state?.name || b.name}</b>
                <span className="ext-badge">{t("ext.builtin")}</span>
                <span className={`ext-state${on ? " is-on" : ""}`}>
                  {on ? t("ext.on") : t("ext.off")}
                </span>
              </label>
              <small className="field-hint">{state?.description || b.description}</small>
            </div>
          </div>
        );
      })}

      {customSkills.map((s) => (
        <div key={s.id} className={`ext-card${s.enabled ? "" : " is-off"}`}>
          <div className="ext-card-main">
            <label className="ext-toggle">
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={(e) => toggleSkill(s.id, e.target.checked)}
              />
              <b>{s.name}</b>
              <span className={`ext-state${s.enabled ? " is-on" : ""}`}>
                {s.enabled ? t("ext.on") : t("ext.off")}
              </span>
            </label>
            <small className="field-hint">{s.description}</small>
          </div>
          <div className="ext-card-actions">
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setEditingSkill(s)}
            >
              {t("common.edit")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() =>
                setAi({
                  extensions: {
                    ...ext,
                    skills: ext.skills.filter((x) => x.id !== s.id),
                  },
                })
              }
            >
              {t("common.delete")}
            </button>
          </div>
        </div>
      ))}

      {editingServer && (
        <McpEditor
          initial={editingServer === "new" ? undefined : editingServer}
          onClose={() => setEditingServer(null)}
          onConfirm={(spec) => {
            const exists = ext.mcpServers.some((x) => x.id === spec.id);
            setServers(
              exists
                ? ext.mcpServers.map((x) => (x.id === spec.id ? spec : x))
                : [...ext.mcpServers, spec],
            );
          }}
        />
      )}
      {editingSkill && (
        <SkillEditor
          initial={editingSkill === "new" ? undefined : editingSkill}
          onClose={() => setEditingSkill(null)}
          onConfirm={(spec) => {
            const exists = ext.skills.some((x) => x.id === spec.id);
            setAi({
              extensions: {
                ...ext,
                skills: exists
                  ? ext.skills.map((x) => (x.id === spec.id ? spec : x))
                  : [...ext.skills, spec],
              },
            });
          }}
        />
      )}
    </>
  );
}

/* ============================ Shell ============================ */

export function SettingsPage({ onOpenHelp }: { onOpenHelp?: () => void }) {
  const open = useUi((s) => s.settingsOpen);
  const setOpen = useUi((s) => s.setSettingsOpen);
  const { settings, setSetting, resolvedTheme, setTheme } = useSettings();
  const { t, locale, setLocale } = useI18n();
  const [cat, setCat] = useState<CategoryId>("general");
  const [appVer, setAppVer] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        setAppVer(await invoke<string>("app_version"));
      } catch {
        /* browser dev */
      }
    })();
  }, []);

  const body = useMemo(() => {
    switch (cat) {
      case "general":
        return (
          <>
            <Field label={t("settings.autoSave")} checkbox>
              <input
                type="checkbox"
                checked={settings.autoSave}
                onChange={(e) => setSetting("autoSave", e.target.checked)}
              />
            </Field>
            <div className="default-app-row">
              <div>
                <div className="default-app-title">
                  {t("settings.defaultApp")}
                </div>
                <small className="field-hint">
                  {t("settings.defaultAppHint")}
                </small>
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  void (async () => {
                    try {
                      const { invoke } = await import("@tauri-apps/api/core");
                      const msg = await invoke<string>(
                        "set_default_markdown_app",
                      );
                      useUi.getState().showToast(msg);
                    } catch (e) {
                      useUi.getState().showToast(String(e));
                    }
                  })();
                }}
              >
                {t("settings.setDefault")}
              </button>
            </div>
            <Field label={t("settings.spellcheck")} checkbox>
              <input
                type="checkbox"
                checked={settings.spellcheck}
                onChange={(e) => setSetting("spellcheck", e.target.checked)}
              />
            </Field>
            <Field label={t("settings.restoreView")} checkbox>
              <input type="checkbox" checked readOnly />
            </Field>
            <Field label={t("settings.language")}>
              <select
                value={locale}
                onChange={(e) =>
                  setLocale(
                    e.target.value === "system"
                      ? detectLocale()
                      : (e.target.value as LocaleId),
                  )
                }
              >
                <option value="system">{t("settings.languageSystem")}</option>
                {LOCALES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="default-app-row">
              <div>
                <div className="default-app-title">
                  {t("settings.clearHistory")}
                </div>
                <small className="field-hint">
                  {t("settings.clearHistoryHint")}
                </small>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  void (async () => {
                    if (!(await confirmDlg(t("settings.clearHistoryConfirm"))))
                      return;
                    await clearAllVersions();
                    useUi.getState().showToast(t("settings.clearHistoryDone"));
                  })();
                }}
              >
                {t("settings.clearHistoryBtn")}
              </button>
            </div>
          </>
        );
      case "appearance":
        return (
          <>
            <Field label={t("settings.writingStyle")}>
              <div className="style-grid">
                {WRITING_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`style-card${settings.writingStyle === s.id ? " is-active" : ""}`}
                    data-style={s.id}
                    onClick={() => setSetting("writingStyle", s.id)}
                  >
                    <span className="style-card-preview">
                      <span className="style-card-h">H1 标题</span>
                      <span className="style-card-p">正文文字 Aa 文字</span>
                    </span>
                    <span className="style-card-name">{s.label}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t("settings.theme")}>
              <select
                value={settings.theme}
                onChange={(e) => setTheme(e.target.value as never)}
              >
                <option value="system">
                  {t("settings.themeSystem", { mode: resolvedTheme })}
                </option>
                <option value="light">{t("settings.themeLight")}</option>
                <option value="dark">{t("settings.themeDark")}</option>
              </select>
            </Field>
            <Field label={t("settings.eyeCare")} checkbox>
              <input
                type="checkbox"
                checked={settings.eyeCare}
                onChange={(e) => setSetting("eyeCare", e.target.checked)}
              />
            </Field>
            <Field
              label={t("settings.fontSize", { size: settings.fontSize })}
            >
              <input
                type="range"
                min={14}
                max={24}
                value={settings.fontSize}
                onChange={(e) => setSetting("fontSize", Number(e.target.value))}
              />
            </Field>
            <Field label={t("settings.lineHeight", { value: settings.lineHeight })}>
              <input
                type="range"
                min={1.5}
                max={2.2}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => setSetting("lineHeight", Number(e.target.value))}
              />
            </Field>
            <Field label={t("settings.customCss")}>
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
            <Field label={t("settings.focusMode")} checkbox>
              <input
                type="checkbox"
                checked={settings.focusMode}
                onChange={(e) => setSetting("focusMode", e.target.checked)}
              />
            </Field>
            <Field label={t("settings.typewriterMode")} checkbox>
              <input
                type="checkbox"
                checked={settings.typewriterMode}
                onChange={(e) => setSetting("typewriterMode", e.target.checked)}
              />
            </Field>
            <Field label={t("settings.showToolbar")} checkbox>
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
      case "extensions":
        return <ExtensionsSection />;
      case "update":
        return <UpdateSection />;
      case "about":
        return (
          <div className="about-page">
            <div className="about-hero">
              <div className="about-logo" aria-hidden="true">M</div>
              <div className="about-hero-text">
                <div className="about-name">
                  MintMD{" "}
                  <span className="about-version">
                    {appVer ? `v${appVer}` : "…"}
                  </span>
                </div>
                <div className="about-tagline">{t("settings.aboutText")}</div>
              </div>
            </div>

            <div className="about-highlights">
              <div className="about-hl">{t("about.local")}</div>
              <div className="about-hl">{t("about.free")}</div>
              <div className="about-hl">{t("about.secure")}</div>
            </div>

            <div className="about-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={() => onOpenHelp?.()}
              >
                {t("about.openHelp")}
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setCat("shortcuts")}
              >
                {t("about.viewShortcuts")}
              </button>
            </div>

            <div className="about-section">
              <div className="about-section-title">{t("about.features")}</div>
              <div className="about-chips">
                {[
                  t("about.f1"),
                  t("about.f2"),
                  t("about.f3"),
                  t("about.f4"),
                  t("about.f5"),
                  t("about.f6"),
                  t("about.f7"),
                  t("about.f8"),
                ].map((s) => (
                  <span key={s} className="about-chip">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="about-section">
              <div className="about-section-title">{t("about.techStack")}</div>
              <div className="about-chips">
                {[
                  "Tauri 2",
                  "React",
                  "TypeScript",
                  "TipTap",
                  "KaTeX",
                  "Mermaid",
                  "ECharts",
                  "Excalidraw",
                ].map((s) => (
                  <span key={s} className="about-chip is-quiet">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="about-section">
              <div className="about-section-title">{t("about.platform")}</div>
              <div className="about-platform">Windows · macOS · Linux</div>
            </div>

            <div className="about-section">
              <div className="about-section-title">{t("about.repo")}</div>
              <button
                type="button"
                className="about-link"
                onClick={() => {
                  void import("@tauri-apps/api/core").then(({ invoke }) =>
                    invoke("open_external", {
                      target: `https://github.com/${DEFAULT_GITHUB_REPO}`,
                    }),
                  );
                }}
              >
                github.com/{DEFAULT_GITHUB_REPO}
              </button>
              <div className="update-hint">{t("about.repoHint")}</div>
            </div>
          </div>
        );
    }
  }, [cat, settings, setSetting, resolvedTheme, setTheme, t, locale, setLocale, appVer]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div
        className="modal settings-page"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-nav">
          <div className="settings-nav-title">{t("settings.title")}</div>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`settings-nav-item${cat === c.id ? " is-active" : ""}`}
              onClick={() => setCat(c.id)}
            >
              {t(c.label)}
            </button>
          ))}
        </div>
        <div className="settings-main">
          <div className="settings-main-head">
            <h2>{t(CATEGORIES.find((c) => c.id === cat)!.label)}</h2>
            <button
              type="button"
              className="icon-btn"
              title={t("settings.close")}
              aria-label={t("common.close")}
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
