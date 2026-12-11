import { useEffect, useState } from "react";
import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";
import { useWorkspace } from "../stores/workspace";
import { useUi } from "../stores/ui";
import { confirmDlg } from "../lib/dialogs";
import {
  clearVersions,
  createSnapshot,
  docKeyFor,
  formatVersionTime,
  listVersions,
  type DocVersion,
} from "../lib/versions";

const SOURCE_LABEL: Record<string, string> = {
  ai: "AI 修改",
  manual: "手动保存",
  import: "导入",
  auto: "自动保存",
  restore: "恢复点",
};

/** Left-sidebar timeline of document snapshots with one-click restore. */
export function HistoryPanel() {
  const { t } = useI18n();
  const active = useWorkspace((s) => s.getActive());
  const [versions, setVersions] = useState<DocVersion[]>([]);
  const [selected, setSelected] = useState<DocVersion | null>(null);
  const showToast = useUi((s) => s.showToast);
  const setCompareTarget = useUi((s) => s.setCompareTarget);

  const docKey = active ? docKeyFor(active.path, active.id) : null;

  const refresh = async () => {
    if (!docKey) {
      setVersions([]);
      return;
    }
    setVersions(await listVersions(docKey));
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey, active?.content]);

  const restore = async (v: DocVersion) => {
    if (!active) return;
    // snapshot the state we're leaving so the restore itself is undoable
    await createSnapshot({
      docKey: docKey!,
      content: active.content,
      source: "restore",
      label: "恢复前状态",
    });
    useWorkspace.getState().setContent(active.id, v.content);
    showToast(t("history.restored"));
    await refresh();
  };

  return (
    <div className="panel history-panel">
      <div className="panel-header is-actions-only">
        <div className="panel-actions">
          <button
            type="button"
            className="icon-btn"
            title={t("history.clear")}
            aria-label={t("history.clear")}
            disabled={!docKey || versions.length === 0}
            onClick={() => {
              if (!docKey) return;
              void (async () => {
                if (!(await confirmDlg(t("history.clearConfirm")))) return;
                await clearVersions(docKey);
                setSelected(null);
                setCompareTarget(null);
                showToast(t("history.cleared"));
                await refresh();
              })();
            }}
          >
            <Icon name="trash" size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t("files.refresh")}
            aria-label={t("files.refresh")}
            onClick={() => void refresh()}
          >
            <Icon name="refresh" size={14} />
          </button>
        </div>
      </div>
      <div className="panel-body">
        {!docKey && <div className="panel-empty">{t("history.noDoc")}</div>}
        {docKey && versions.length === 0 && (
          <div className="panel-empty">{t("history.empty")}</div>
        )}
        <div className="history-list">
          <div className="history-row is-current">
            <span className="history-dot is-current" />
            <div>
              <div className="history-title">{t("history.current")}</div>
              <div className="history-meta">
                {active ? `${active.content.length.toLocaleString()} ${t("history.chars")}` : ""}
              </div>
            </div>
          </div>
          {versions.map((v) => (
            <div
              key={v.id}
              className={`history-row${selected?.id === v.id ? " is-selected" : ""}`}
              onClick={() => {
                setSelected(v);
                setCompareTarget({
                  id: v.id,
                  content: v.content,
                  label: `${SOURCE_LABEL[v.source] ?? v.source} · ${formatVersionTime(v.timestamp)}`,
                });
              }}
            >
              <span className="history-dot" />
              <div className="history-main">
                <div className="history-title">
                  {SOURCE_LABEL[v.source] ?? v.source}
                  {v.label ? ` · ${v.label}` : ""}
                </div>
                <div className="history-meta">
                  {formatVersionTime(v.timestamp)} ·{" "}
                  {v.content.length.toLocaleString()} {t("history.chars")}
                </div>
              </div>
              <button
                type="button"
                className="ghost-btn history-restore"
                title={t("history.compare")}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected(v);
                  setCompareTarget({
                    id: v.id,
                    content: v.content,
                    label: `${SOURCE_LABEL[v.source] ?? v.source} · ${formatVersionTime(v.timestamp)}`,
                  });
                }}
              >
                {t("history.compare")}
              </button>
              <button
                type="button"
                className="ghost-btn history-restore"
                title={t("history.restore")}
                onClick={(e) => {
                  e.stopPropagation();
                  void restore(v);
                }}
              >
                {t("history.restore")}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
