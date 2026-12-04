import { useState } from "react";
import { useI18n } from "../i18n";
import type { McpServerConfig, SkillConfig } from "../types";

/** Dialog for authoring a custom MCP server (command + args + env). */
export function McpEditor({
  initial,
  onConfirm,
  onClose,
}: {
  initial?: McpServerConfig;
  onConfirm: (spec: McpServerConfig) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [command, setCommand] = useState(initial?.command ?? "npx");
  const [args, setArgs] = useState((initial?.args ?? ["-y", "@modelcontextprotocol/server-"]).join(" "));
  const [env, setEnv] = useState(
    Object.entries(initial?.env ?? {})
      .map(([k, v]) => `${k}=${v}`)
      .join("\n"),
  );

  const submit = () => {
    const envMap: Record<string, string> = {};
    for (const line of env.split("\n")) {
      const i = line.indexOf("=");
      if (i > 0) envMap[line.slice(0, i).trim()] = line.slice(i + 1);
    }
    onConfirm({
      id: initial?.id ?? `mcp-${Date.now().toString(36)}`,
      name: name.trim() || t("ext.mcp"),
      description: description.trim() || undefined,
      command: command.trim() || "npx",
      args: args.split(/\s+/).filter(Boolean),
      env: envMap,
      enabled: initial?.enabled ?? true,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal ext-editor" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{initial ? t("ext.editServer") : t("ext.addServer")}</h2>
          <button
            type="button"
            className="icon-btn"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="modal-body">
          <label className="field">
            <span>{t("ext.name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="文件系统" />
          </label>
          <label className="field">
            <span>{t("ext.description")}</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("ext.descriptionHint")}
            />
          </label>
          <label className="field">
            <span>{t("ext.command")}</span>
            <input value={command} onChange={(e) => setCommand(e.target.value)} placeholder="npx" />
          </label>
          <label className="field">
            <span>{t("ext.args")}</span>
            <input
              value={args}
              onChange={(e) => setArgs(e.target.value)}
              placeholder="-y @modelcontextprotocol/server-filesystem ."
            />
          </label>
          <label className="field">
            <span>{t("ext.env")}</span>
            <textarea
              rows={3}
              value={env}
              onChange={(e) => setEnv(e.target.value)}
              placeholder={"KEY=value"}
            />
          </label>
        </div>
        <div className="ie-footer">
          <span className="about-text">{t("ext.mcpHint")}</span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="primary-btn" onClick={submit}>
              {t("common.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Dialog for authoring a custom skill (prompt fragment injected into the system prompt). */
export function SkillEditor({
  initial,
  onConfirm,
  onClose,
}: {
  initial?: SkillConfig;
  onConfirm: (spec: SkillConfig) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [content, setContent] = useState(initial?.content ?? "");

  const submit = () => {
    onConfirm({
      id: initial?.id ?? `skill-${Date.now().toString(36)}`,
      name: name.trim() || t("ext.skills"),
      description: description.trim(),
      content: content.trim(),
      enabled: initial?.enabled ?? true,
      builtin: initial?.builtin ?? false,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal ext-editor" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{initial ? t("ext.editSkill") : t("ext.addSkill")}</h2>
          <button
            type="button"
            className="icon-btn"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="modal-body">
          <label className="field">
            <span>{t("ext.name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="学术写作" />
          </label>
          <label className="field">
            <span>{t("ext.description")}</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("ext.descriptionHint")}
            />
          </label>
          <label className="field">
            <span>{t("ext.skillContent")}</span>
            <textarea
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t("ext.skillContentHint")}
            />
          </label>
        </div>
        <div className="ie-footer">
          <span className="about-text">{t("ext.skillHint")}</span>
          <div className="ie-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={!content.trim()}
              onClick={submit}
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
