import { useCallback, useEffect, useState } from "react";
import { useI18n, t } from "../i18n";
import {
  createDirectory,
  isTauri,
  listDirectory,
  type FileEntry,
} from "../lib/tauri";
import { useWorkspace } from "../stores/workspace";
import { useUi } from "../stores/ui";
import { promptDlg } from "../lib/dialogs";
import { Icon } from "../ui/Icon";

async function pickFolder(): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const dir = await open({ directory: true, multiple: false, title: t("files.openFolder") });
    return typeof dir === "string" ? dir : null;
  }
  return null;
}

async function pickFile(): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const file = await open({
      multiple: false,
      title: t("files.openFile"),
      filters: [
        { name: "Markdown", extensions: ["md", "markdown", "txt"] },
        { name: t("files.allFiles"), extensions: ["*"] },
      ],
    });
    return typeof file === "string" ? file : null;
  }
  return null;
}

function TreeRow({
  entry,
  depth,
  onOpen,
}: {
  entry: FileEntry;
  depth: number;
  onOpen: (path: string, isDir: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<FileEntry[] | null>(null);

  const toggle = async () => {
    if (!entry.is_dir) {
      onOpen(entry.path, false);
      return;
    }
    if (!expanded && children === null) {
      try {
        const list = await listDirectory(entry.path);
        setChildren(list);
      } catch {
        setChildren([]);
      }
    }
    setExpanded((v) => !v);
  };

  return (
    <>
      <button
        type="button"
        className="tree-row"
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={toggle}
      >
        <span className="tree-icon">
          {entry.is_dir ? (
            <Icon name={expanded ? "chevronDown" : "chevronRight"} size={12} />
          ) : (
            <Icon name="fileNew" size={12} />
          )}
        </span>
        <span className="tree-name">{entry.name}</span>
      </button>
      {expanded &&
        children?.map((c) => (
          <TreeRow key={c.path} entry={c} depth={depth + 1} onOpen={onOpen} />
        ))}
    </>
  );
}

export function FileTree() {
  const { t } = useI18n();
  const workspacePath = useWorkspace((s) => s.workspacePath);
  const openFolder = useWorkspace((s) => s.openFolder);
  const openPath = useWorkspace((s) => s.openPath);
  const showToast = useUi((s) => s.showToast);
  const [roots, setRoots] = useState<FileEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspacePath) {
      setRoots([]);
      return;
    }
    try {
      const list = await listDirectory(workspacePath);
      setRoots(list);
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, [workspacePath]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /**
   * Open in the editor when the file is text; otherwise hand it to the
   * system default app (binary formats like pdf/png can't be edited here
   * but must not error out either). Only toast when both paths fail.
   */
  const openAnyFile = async (path: string) => {
    try {
      await openPath(path);
    } catch (e) {
      try {
        const { openPath: openWithSystem } = await import(
          "@tauri-apps/plugin-opener"
        );
        await openWithSystem(path);
      } catch {
        showToast(t("toast.openFailed", { error: String(e) }));
      }
    }
  };

  const onOpen = async (path: string, isDir: boolean) => {
    if (isDir) return;
    await openAnyFile(path);
  };

  return (
    <div className="panel file-tree">
      <div className="panel-header is-actions-only">
        <div className="panel-actions">
          <button
            type="button"
            className="icon-btn"
            title={t("files.openFile")}
            aria-label={t("files.openFile")}
            onClick={async () => {
              const f = await pickFile();
              if (f) await openAnyFile(f);
            }}
          >
            <Icon name="fileOpen" size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t("files.openFolder")}
            aria-label={t("files.openFolder")}
            onClick={async () => {
              const dir = await pickFolder();
              if (dir) openFolder(dir);
            }}
          >
            <Icon name="folder" size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t("files.refresh")}
            aria-label={t("files.refresh")}
            onClick={() => void refresh()}
          >
            <Icon name="refresh" size={15} />
          </button>
        </div>
      </div>
      <div className="panel-body">
        {!workspacePath && (
          <div className="panel-empty">
            <p>{t("files.empty")}</p>
            <button
              type="button"
              className="primary-btn"
              onClick={async () => {
                const dir = await pickFolder();
                if (dir) openFolder(dir);
              }}
            >
              {t("files.openFolderBtn")}
            </button>
          </div>
        )}
        {error && <div className="panel-error">{error}</div>}
        {workspacePath && (
          <>
            <div className="tree-root-label">{workspacePath.split(/[/\\]/).pop()}</div>
            {roots.map((e) => (
              <TreeRow key={e.path} entry={e} depth={0} onOpen={(p, d) => void onOpen(p, d)} />
            ))}
            <div className="tree-footer">
              <button
                type="button"
                className="ghost-btn"
                onClick={async () => {
                  const name = await promptDlg(t("prompt.newFile"), "untitled.md");
                  if (!name || !workspacePath) return;
                  const path = `${workspacePath.replace(/[/\\]$/, "")}/${name}`;
                  await openPath(path).catch(() => {
                    void (async () => {
                      const { writeTextFile } = await import("../lib/tauri");
                      await writeTextFile(path, `# ${name.replace(/\.md$/, "")}\n\n`);
                      await openPath(path);
                      await refresh();
                    })();
                  });
                  await refresh();
                }}
              >
                {t("files.newFile")}
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={async () => {
                  const name = await promptDlg(t("prompt.newFolder"), "new-folder");
                  if (!name || !workspacePath) return;
                  await createDirectory(
                    `${workspacePath.replace(/[/\\]$/, "")}/${name}`,
                  );
                  await refresh();
                }}
              >
                {t("files.newFolder")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
