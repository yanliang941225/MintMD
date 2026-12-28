import { useCallback, useEffect, useRef, useState } from "react";
import { MintEditor, editorToMarkdown } from "./editor/MintEditor";
import {
  SourceEditor,
  type SourceEditorHandle,
} from "./editor/SourceEditor";
import { EditorToolbar } from "./editor/EditorToolbar";
import { ViewModeSwitch } from "./editor/ViewModeSwitch";
import { getLiveEditor } from "./editor/bridge";
import { usePanelResize } from "./ui/use-panel-resize";
import { FileTree } from "./panels/FileTree";
import { Outline } from "./panels/Outline";
import { HistoryPanel } from "./panels/HistoryPanel";
import { FindReplace } from "./panels/FindReplace";
import { AiSidebar } from "./panels/AiSidebar";
import { SettingsPage } from "./panels/SettingsPage";
import { SelectionAiToolbar } from "./panels/SelectionAiToolbar";
import { DiffEditor } from "./panels/DiffEditor";
import { useSettings } from "./stores/settings";
import { useWorkspace } from "./stores/workspace";
import { useUi } from "./stores/ui";
import { useChatSessions } from "./stores/chat-sessions";
import { isTauri, pathExists } from "./lib/tauri";
import { exportDocument } from "./export/export";
import { pickAndStoreImage, saveImageBytes } from "./lib/image-store";
import { outlineFromMarkdown } from "./lib/outline-tree";
import { createSnapshot, docKeyFor, pruneOrphanVersions } from "./lib/versions";
import {
  onImageEditRequest,
  type ImageEditRequest,
} from "./editor/portable-image";
import {
  ImageEditor,
  type ImageEditorSource,
} from "./panels/ImageEditor";
import { WebClipper } from "./panels/WebClipper";
import { UpdateBanner } from "./ui/UpdateBanner";
import { checkForUpdates } from "./lib/updater";
import { confirmDlg } from "./lib/dialogs";
import { HelpPanel } from "./panels/HelpPanel";
import { ImportDialog } from "./panels/ImportDialog";
import { WhiteboardEditor } from "./panels/WhiteboardEditor";
import { onWhiteboardEdit } from "./editor/whiteboard-bus";
import { Icon } from "./ui/Icon";
import { WRITING_STYLES } from "./types";
import {
  I18nProvider,
  detectLocale,
  getLocale,
  setGlobalLocale,
  translate,
  useI18n,
  type LocaleId,
} from "./i18n";
import type { MessageKey } from "./i18n";
import type { ViewMode } from "./types";
import { useShortcuts } from "./app/use-shortcuts";

const MODE_LABEL: Record<ViewMode, MessageKey> = {
  read: "mode.read",
  write: "mode.write",
  source: "mode.source",
  split: "mode.split",
};

function AppInner() {
  const { t: tr } = useI18n();
  const k = (key: MessageKey, vars?: Record<string, string | number>) =>
    tr(key, vars);

  const initSettings = useSettings((s) => s.init);
  const settings = useSettings((s) => s.settings);
  const resolvedTheme = useSettings((s) => s.resolvedTheme);
  const ws = useWorkspace();
  const ui = useUi();
  const [leftTab, setLeftTab] = useState<"files" | "outline" | "history">("files");
  const [exporting, setExporting] = useState(false);
  const [statusStyleOpen, setStatusStyleOpen] = useState(false);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const statusStyleRef = useRef<HTMLDivElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const saveTimers = useRef<Map<string, number>>(new Map());
  const lastAutoSnapshot = useRef<Map<string, number>>(new Map());
  const sourceRef = useRef<SourceEditorHandle>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [imageEdit, setImageEdit] = useState<ImageEditorSource | null>(null);
  const [clipOpen, setClipOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [boardEdit, setBoardEdit] = useState<{
    source: string;
    pos: number;
    mode: "insert" | "replace";
  } | null>(null);
  const imageEditPos = useRef<number>(-1);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);
  const [previewContent, setPreviewContent] = useState("");

  const active = ws.getActive();
  const viewMode = settings.viewMode;
  const compareTarget = useUi((s) => s.compareTarget);
  const setCompareTarget = useUi((s) => s.setCompareTarget);
  const toolbarVisible = settings.toolbarVisible;

  // Reading mode is for reading — keep the AI panel out of the way by
  // default and bring back whatever it was when leaving reading.
  const aiOpenBeforeRead = useRef<boolean | null>(null);
  const setViewMode = (mode: ViewMode) => {
    const ui = useUi.getState();
    if (mode === "read") {
      if (aiOpenBeforeRead.current === null) {
        aiOpenBeforeRead.current = ui.aiOpen;
        if (ui.aiOpen) ui.setAiOpen(false);
      }
    } else if (aiOpenBeforeRead.current !== null) {
      if (aiOpenBeforeRead.current) ui.setAiOpen(true);
      aiOpenBeforeRead.current = null;
    }
    useSettings.getState().setSetting("viewMode", mode);
    ui.setViewMode(mode);
  };

  // Empty editor state — a centered hero instead of a bare hint line.
  const noDocEmpty = (compact = false) => (
    <div className={`editor-empty${compact ? " is-compact" : ""}`}>
      <span className="editor-empty-logo" aria-hidden>
        <Icon name="fileNew" size={22} />
      </span>
      <p className="editor-empty-title">{k("status.noDoc")}</p>
      {!compact && (
        <>
          <p className="editor-empty-sub">
            {ws.workspacePath
              ? k("empty.noDocSubInFolder")
              : k("empty.noDocSub")}
          </p>
          <div className="editor-empty-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                ws.openNew();
                setViewMode("write");
              }}
            >
              {k("act.fileNew")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                void (async () => {
                  try {
                    const { open } = await import("@tauri-apps/plugin-dialog");
                    const dir = await open({
                      directory: true,
                      multiple: false,
                      title: k("files.openFolder"),
                    });
                    if (typeof dir === "string") ws.openFolder(dir);
                  } catch (e) {
                    console.error("open folder failed", e);
                  }
                })();
              }}
            >
              {k("files.openFolderBtn")}
            </button>
          </div>
        </>
      )}
    </div>
  );

  // Opening a document for reading: land on the outline so the headings
  // are ready to navigate.
  const openInReadMode = () => {
    setViewMode("read");
    setLeftTab("outline");
    const s = useUi.getState();
    if (s.leftPanel === "hidden") s.setLeftPanel("files");
  };

  // Closing tabs: ⌘W (and the tab ×) close one tab; when the last tab is
  // gone, ask before quitting instead of tearing the app down silently.
  const lastCloseTabAt = useRef(0);
  const closeTab = useCallback(async (id?: string) => {
    if (id === undefined) {
      // The macOS menu item and the webview key handler can both fire for
      // one key press — ignore a repeat within 300ms.
      const now = Date.now();
      if (now - lastCloseTabAt.current < 300) return;
      lastCloseTabAt.current = now;
    }
    const target = id ?? useWorkspace.getState().getActive()?.id;
    if (target) await useWorkspace.getState().closeFile(target);
    if (useWorkspace.getState().files.length === 0) {
      if (await confirmDlg(translate(getLocale(), "app.quitConfirm"))) {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          await getCurrentWindow().close();
        } catch (e) {
          // Never swallow silently — a missing window permission here just
          // made the quit dialog's OK do nothing.
          console.error("close window failed", e);
        }
      }
    }
  }, []);

  // macOS menu 「关闭标签页 ⌘W」 → same handler as the key binding.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen("mintmd://close-tab", () => void closeTab());
      } catch {
        /* browser dev */
      }
    })();
    return () => unlisten?.();
  }, [closeTab]);

  // macOS menu 「全选 ⌘A」 → focus the editor and select everything.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen("mintmd://select-all", () => {
          const ed = getLiveEditor();
          ed?.chain().focus().selectAll().run();
        });
      } catch {
        /* browser dev */
      }
    })();
    return () => unlisten?.();
  }, []);

  // Silent startup update check — a bad network must never disturb the app.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const info = await checkForUpdates(
            useSettings.getState().settings.updateRepo,
          );
          if (info) useUi.getState().setUpdateInfo(info);
        } catch {
          /* offline or slow — stay quiet */
        }
      })();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  // Version-history hygiene: age/global caps ride along every snapshot, but
  // orphans (deleted files, abandoned untitled drafts) need workspace and
  // disk knowledge that only exists here. Run once after boot; never let a
  // prune failure disturb startup.
  useEffect(() => {
    void (async () => {
      try {
        await pruneOrphanVersions({
          isDocOpen: (key) =>
            useWorkspace
              .getState()
              .files.some((f) => docKeyFor(f.path, f.id) === key),
          pathExists: async (p) => (isTauri() ? await pathExists(p) : true),
        });
      } catch (e) {
        console.error("version prune failed", e);
      }
    })();
  }, []);

  // Tab strip overflow → fade edges so wheel-scrollable tabs stay discoverable.
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const update = () => {
      const overflow = el.scrollWidth > el.clientWidth + 4;
      el.classList.toggle("has-overflow", overflow);
      el.classList.toggle("at-start", el.scrollLeft <= 2);
      el.classList.toggle(
        "at-end",
        el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
      );
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [ws.files.length]);

  // Window close (red button / Alt+F4 / quit) must not silently drop
  // unsaved work.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        unlisten = await getCurrentWindow().onCloseRequested(async (event) => {
          const dirty = useWorkspace.getState().files.some((f) => f.dirty);
          if (
            dirty &&
            !(await confirmDlg(translate(getLocale(), "app.dirtyQuitConfirm")))
          ) {
            event.preventDefault();
          }
        });
      } catch {
        /* browser dev */
      }
    })();
    return () => unlisten?.();
  }, []);

  // Left sidebar drag-to-resize (same affordance as the AI sidebar)
  const leftResize = usePanelResize({
    side: "left",
    width: settings.sidebarWidth,
    setWidth: (w) => useSettings.getState().setSetting("sidebarWidth", w),
    min: 200,
    max: 520,
    defaultWidth: 240,
  });

  // Hydrate settings first — anything that persists settings must wait
  // for this, or it would overwrite the saved values with defaults.
  const bootstrapped = useRef(false);
  useEffect(() => {
    void initSettings().then((hadSaved) => {
      useUi
        .getState()
        .setViewMode(useSettings.getState().settings.viewMode);
      // Open a blank document once hydration is done (guard StrictMode
      // double-run). First launch has no saved mode — start in write so
      // the blank doc is immediately editable.
      if (bootstrapped.current) return;
      bootstrapped.current = true;
      if (useWorkspace.getState().files.length === 0) {
        useWorkspace.getState().openNew();
        if (!hadSaved) setViewMode("write");
      }
    });
  }, [initSettings]);

  // Whiteboard (Excalidraw) edit requests from diagram blocks
  useEffect(() => {
    return onWhiteboardEdit((req) => {
      setBoardEdit({ source: req.source, pos: req.pos, mode: req.mode });
    });
  }, []);

  // OS "open with" / double-click on .md files (macOS Opened event, Win/Linux argv)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    const openFromOs = (path: string) => {
      if (!path) return;
      void useWorkspace
        .getState()
        .openPath(path)
        .then(() => openInReadMode())
        .catch(() => undefined);
    };
    void (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<string>("mintmd://open-file", (e) =>
          openFromOs(e.payload),
        );
        // The OS may deliver the document before this listener existed —
        // pick up whatever Rust buffered for us.
        const { invoke } = await import("@tauri-apps/api/core");
        const pending = await invoke<string | null>("take_pending_open_file");
        if (pending) openFromOs(pending);
      } catch {
        /* browser dev */
      }
    })();
    return () => {
      unlisten?.();
    };
  }, []);

  // Drag & drop .md files onto the window → open in reading mode.
  // The window config sets dragDropEnabled:false so Tauri's own drag-drop
  // handler stays out of the way — otherwise the webview never sees HTML5
  // drops and file drags into the AI sidebar (attachments) or onto the
  // editor (image paste-equivalent) silently do nothing in the packaged
  // app. Drops already handled deeper in the tree (sidebar, editor) call
  // preventDefault and are skipped here.
  useEffect(() => {
    const openDroppedFiles = (files: File[]) => {
      const md = files.filter((f) => /\.(md|markdown|txt)$/i.test(f.name));
      if (!md.length) return;
      void (async () => {
        for (const f of md) {
          const path = (f as File & { path?: string }).path;
          if (path) {
            await useWorkspace.getState().openPath(path).catch(() => undefined);
            continue;
          }
          const text = await f.text().catch(() => "");
          const id = useWorkspace.getState().openNew();
          useWorkspace.getState().setContent(id, text);
          useWorkspace.getState().renameFile(id, f.name);
        }
        openInReadMode();
      })();
    };

    const onDrop = (e: DragEvent) => {
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (!files.length) return;
      if (e.defaultPrevented) return; // AI sidebar / editor took it
      e.preventDefault();
      openDroppedFiles(files);
    };
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    };
    window.addEventListener("drop", onDrop);
    window.addEventListener("dragover", onOver);
    return () => {
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("dragover", onOver);
    };
  }, []);
  useEffect(() => {
    void useChatSessions.getState().init();
  }, []);

  // Image edit requests from clicking "edit" on an image node
  useEffect(() => {
    return onImageEditRequest((req: ImageEditRequest) => {
      imageEditPos.current = req.pos;
      setImageEdit({ src: req.src, ref: req.ref, filePath: null });
    });
  }, []);

  // Custom CSS
  useEffect(() => {
    let el = document.getElementById(
      "mint-custom-css",
    ) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement("style");
      el.id = "mint-custom-css";
      document.head.appendChild(el);
    }
    el.textContent = settings.customCss || "";
  }, [settings.customCss]);

  // Click outside the status style / file menu closes it
  useEffect(() => {
    if (!statusStyleOpen && !fileMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (statusStyleRef.current && !statusStyleRef.current.contains(e.target as Node)) {
        setStatusStyleOpen(false);
      }
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [statusStyleOpen, fileMenuOpen]);

  const onContentChange = useCallback((id: string, md: string) => {
    const { files } = useWorkspace.getState();
    const current = files.find((f) => f.id === id);
    if (current && current.content !== md) {
      useWorkspace.getState().setContent(id, md);
    } else {
      return;
    }
    if (useSettings.getState().settings.autoSave) {
      const timers = saveTimers.current;
      const prev = timers.get(id);
      if (prev) window.clearTimeout(prev);
      timers.set(
        id,
        window.setTimeout(() => {
          timers.delete(id);
          void useWorkspace.getState().saveFile(id);
          const f = useWorkspace.getState().files.find((x) => x.id === id);
          if (f) {
            const now = Date.now();
            const last = lastAutoSnapshot.current.get(id) ?? 0;
            if (now - last > 45_000) {
              lastAutoSnapshot.current.set(id, now);
              void createSnapshot({
                docKey: docKeyFor(f.path, f.id),
                content: f.content,
                source: "auto",
                label: "自动保存",
              });
            }
          }
        }, 500),
      );
    }
  }, []);

  // Split-view: debounce source → preview so typing stays snappy
  useEffect(() => {
    if (viewMode !== "split" || !active) {
      return;
    }
    const timer = window.setTimeout(() => {
      setPreviewContent(active.content);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [viewMode, active?.id, active?.content]);

  // Source/split mode has no ProseMirror to walk — parse headings from text.
  useEffect(() => {
    if (viewMode !== "source" && viewMode !== "split") return;
    if (!active) return;
    ui.setOutline(outlineFromMarkdown(active.content));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, active?.id, active?.content]);

  // Keep the status-bar counts honest while editing source (split/源码).
  // `setCounts` is a stable zustand action — never depend on the `ui` object
  // itself, or the store write re-triggers this effect forever.
  const setCounts = useUi((s) => s.setCounts);
  useEffect(() => {
    if (viewMode !== "source" && viewMode !== "split") return;
    if (!active) return;
    const text = active.content.replace(/```[\s\S]*?```/g, " ");
    const latin = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
    const cjk = text.match(/[぀-ヿ一-鿿]/g)?.length ?? 0;
    const chars = text.replace(/\s/g, "").length;
    setCounts(latin + cjk, chars);
  }, [viewMode, active?.id, active?.content, setCounts]);

  // Closing the last document leaves no editor to refresh the outline or
  // the word counts — clear both, or the panel keeps the dead doc's data.
  const setOutline = useUi((s) => s.setOutline);
  useEffect(() => {
    if (active) return;
    setOutline([]);
    setCounts(0, 0);
  }, [active, setOutline, setCounts]);

  // macOS WKWebView auto-capitalizes the first letter of text inputs
  // (system "Capitalize words" behavior). Disable it everywhere — URLs,
  // search terms, code and API keys are case-sensitive. A focusin listener
  // covers every input/textarea, including ones added later.
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
      el.setAttribute("autocapitalize", "none");
      el.setAttribute("autocorrect", "off");
      el.setAttribute("spellcheck", "false");
    };
    document.addEventListener("focusin", onFocus, true);
    return () => document.removeEventListener("focusin", onFocus, true);
  }, []);

  // Reset preview when switching documents
  useEffect(() => {
    if (active) setPreviewContent(active.content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  const handleInsertImage = useCallback(async () => {
    const editor = getLiveEditor();
    const stored = await pickAndStoreImage();
    if (!stored) return;
    if (editor && viewMode === "write") {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "image",
          attrs: { src: stored.displayUrl, ref: stored.ref, alt: "image" },
        })
        .run();
    } else {
      sourceRef.current?.insert(`![image](${stored.ref})`);
    }
    ui.showToast(k("toast.imageSaved", { ref: stored.ref }));
  }, [viewMode, ui]);

  // Keyboard shortcuts — data-driven registry (editable in Settings)
  useShortcuts(
    {
      newDoc: () => {
        ws.openNew();
        setViewMode("write");
      },
      openDoc: () => void handleOpen(),
      save: () => void handleSave(),
      saveAs: () => void handleSaveAs(),
      closeTab: () => void closeTab(),
      find: () => {
        ui.setFindMode("find");
        ui.setFindOpen(true);
      },
      replace: () => {
        ui.setFindMode("replace");
        ui.setFindOpen(true);
      },
      setViewMode,
      toggleFocus: () =>
        useSettings
          .getState()
          .setSetting("focusMode", !useSettings.getState().settings.focusMode),
      toggleTypewriter: () =>
        useSettings
          .getState()
          .setSetting(
            "typewriterMode",
            !useSettings.getState().settings.typewriterMode,
          ),
      toggleToolbar: () =>
        useSettings
          .getState()
          .setSetting(
            "toolbarVisible",
            !useSettings.getState().settings.toolbarVisible,
          ),
      toggleSidebar: () =>
        ui.setLeftPanel(ui.leftPanel === "hidden" ? "files" : "hidden"),
      toggleAi: () => ui.toggleAi(),
      insertImage: () => void handleInsertImage(),
      openClipper: () => setClipOpen(true),
      getSource: () => sourceRef.current,
      isSourceMode: () => {
        const m = useUi.getState().viewMode;
        return m === "source" || m === "split";
      },
    },
    settings.keymapOverrides ?? {},
  );

  const handleSave = async () => {
    const file = ws.getActive();
    if (!file) return;
    if (!file.path) {
      await handleSaveAs();
      return;
    }
    const ok = await ws.saveFile(file.id);
    if (ok) {
      void createSnapshot({
        docKey: docKeyFor(file.path, file.id),
        content: file.content,
        source: "manual",
        label: "手动保存",
      });
    }
    ui.showToast(ok ? k("toast.saved") : k("toast.saveFailed"));
  };

  const handleSaveAs = async () => {
    const file = ws.getActive();
    if (!file) return;
    if (!isTauri()) {
      const blob = new Blob([file.content], { type: "text/markdown" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name || "untitled.md";
      a.click();
      ui.showToast(k("toast.saved"));
      return;
    }
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({
      title: k("menu.saveAs"),
      defaultPath: file.name || "untitled.md",
      filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
    });
    if (!path) return;
    const ok = await ws.saveFileAs(file.id, path);
    ui.showToast(ok ? k("toast.saved") : k("toast.saveFailed"));
  };

  const handleOpen = async () => {
    if (!isTauri()) return;
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      title: k("menu.open"),
      filters: [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }],
    });
    if (typeof path === "string") {
      await ws.openPath(path);
      openInReadMode();
    }
  };

  const handleExport = async (format: "html" | "pdf" | "docx" | "md") => {
    const file = ws.getActive();
    if (!file) return;
    setExporting(true);
    try {
      const md =
        file.content ||
        (getLiveEditor() ? editorToMarkdown(getLiveEditor()!) : "");
      await exportDocument(
        format,
        md,
        file.name.replace(/\.(md|markdown)$/i, "") || "document",
      );
      ui.showToast(k("toast.exported", { format: format.toUpperCase() }));
    } catch (e) {
      ui.showToast(k("toast.exportFailed", { error: String(e) }));
    } finally {
      setExporting(false);
    }
  };

  /** Rename a tab; also renames the file on disk when it is saved. */
  const commitRename = async (id: string) => {
    setRenamingId(null);
    const next = renameDraft.trim();
    const file = useWorkspace.getState().files.find((f) => f.id === id);
    if (!file || !next || next === file.name) return;
    const name = /\.md$/i.test(next) ? next : `${next}.md`;
    if (file.path) {
      try {
        const newPath = file.path.replace(/[^/\\]+$/, name);
        const { rename } = await import("@tauri-apps/plugin-fs");
        await rename(file.path, newPath);
        useWorkspace.setState((s) => ({
          files: s.files.map((f) =>
            f.id === id ? { ...f, name, path: newPath } : f,
          ),
        }));
        ui.showToast(k("toast.renamed", { name }));
        return;
      } catch (e) {
        ui.showToast(String(e));
        return;
      }
    }
    useWorkspace.getState().renameFile(id, name);
  };

  const toggleTheme = () => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    useSettings.getState().setTheme(next);
  };

  const handleSourceScroll = (ratio: number) => {
    const el = previewScrollRef.current;
    if (!el || syncingScroll.current) return;
    syncingScroll.current = true;
    const max = el.scrollHeight - el.clientHeight;
    el.scrollTop = ratio * max;
    requestAnimationFrame(() => {
      syncingScroll.current = false;
    });
  };

  return (
    <div className="app-shell">
      <header className="app-titlebar">
        <div className="app-brand">
          <span className="app-logo" aria-hidden>
            M
          </span>
          <span className="app-name">MintMD</span>
        </div>

        <nav className="menu-bar">
          <div
            className={`menu-dropdown${fileMenuOpen ? " is-open" : ""}`}
            ref={fileMenuRef}
          >
            <button
              type="button"
              className="menu-btn"
              aria-haspopup="menu"
              aria-expanded={fileMenuOpen}
              onClick={() => setFileMenuOpen((v) => !v)}
            >
              {k("menu.file")} <span className="menu-caret">▾</span>
            </button>
            <div className="menu-dropdown-content file-menu" role="menu">
              <button type="button" onClick={() => { setFileMenuOpen(false); ws.openNew(); setViewMode("write"); }}>
                {k("menu.new")}
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleOpen(); }}>
                {k("menu.open")}
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleSave(); }}>
                {k("menu.save")}
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleSaveAs(); }}>
                {k("menu.saveAs")}
              </button>
              <div className="menu-sep" />
              <button type="button" onClick={() => { setFileMenuOpen(false); setClipOpen(true); }}>
                {k("menu.webClip")}
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); setImportOpen(true); }}>
                {k("menu.import")}
              </button>
              <div className="menu-sep" />
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleExport("md"); }}>
                {k("menu.export")} · Markdown
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleExport("html"); }}>
                {k("menu.export")} · HTML
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleExport("pdf"); }}>
                {k("menu.export")} · PDF
              </button>
              <button type="button" onClick={() => { setFileMenuOpen(false); void handleExport("docx"); }}>
                {k("menu.export")} · {k("menu.exportDocx")}
              </button>
            </div>
          </div>
        </nav>

        <div
          ref={tabsRef}
          className={`titlebar-tabs${
            ws.files.length >= 5 ? " is-compact" : ""
          }${ws.files.length >= 8 ? " is-tight" : ""}`}
        >
          {ws.files.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`tab${f.id === ws.activeId ? " is-active" : ""}`}
              onClick={() => ws.setActive(f.id)}
              onDoubleClick={() => {
                setRenamingId(f.id);
                setRenameDraft(f.name);
              }}
              title={f.name}
            >
              {renamingId === f.id ? (
                <input
                  className="tab-rename"
                  value={renameDraft}
                  autoFocus
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => void commitRename(f.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void commitRename(f.id);
                    } else if (e.key === "Escape") {
                      setRenamingId(null);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span className="tab-name">
                  {f.dirty ? "● " : ""}
                  {f.name}
                </span>
              )}
              <span
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  void closeTab(f.id);
                }}
              >
                ×
              </span>
            </button>
          ))}
        </div>

        <div className="titlebar-actions">
          <ViewModeSwitch value={viewMode} onChange={setViewMode} compact />
          <button
            type="button"
            className={`icon-btn${toolbarVisible ? " is-on" : ""}`}
            title={toolbarVisible ? k("action.toolbarHide", { shortcut: "⌘⇧T" }) : k("action.toolbarShow", { shortcut: "⌘⇧T" })}
            aria-label={k("action.toolbarShow")}
            onClick={() =>
              useSettings
                .getState()
                .setSetting("toolbarVisible", !toolbarVisible)
            }
          >
            <Icon name="toolbar" size={15} />
            <span className="tb-label">{k("act.viewToolbarShort")}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            title={k("action.webClip", { shortcut: "⌘⇧C" })}
            aria-label={k("act.webClipShort")}
            onClick={() => setClipOpen(true)}
          >
            <Icon name="globe" size={15} />
            <span className="tb-label">{k("act.webClipShort")}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            title={k("action.find", { shortcut: "⌘F" })}
            aria-label={k("act.editFind")}
            onClick={() => {
              ui.setFindMode("find");
              ui.setFindOpen(true);
            }}
          >
            <Icon name="search" size={16} />
          </button>
          <button
            type="button"
            className="ai-cta-btn"
            title={k("action.ai", { shortcut: "⌘J" })}
            aria-label={k("act.viewAi")}
            onClick={() => ui.toggleAi()}
          >
            <Icon name="ai" size={15} /> AI
          </button>
          <button
            type="button"
            className="icon-btn"
            title={resolvedTheme === "dark" ? k("action.themeToLight") : k("action.themeToDark")}
            aria-label={k("settings.theme")}
            onClick={toggleTheme}
          >
            <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={k("help.title")}
            aria-label={k("help.title")}
            onClick={() => setHelpOpen(true)}
          >
            <Icon name="help" size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={k("action.settings")}
            aria-label={k("action.settings")}
            onClick={() => ui.setSettingsOpen(true)}
          >
            <Icon name="settings" size={16} />
          </button>
        </div>
      </header>

      <div className="app-body">
        {ui.leftPanel === "hidden" && (
          <button
            type="button"
            className="sidebar-reveal"
            title={k("action.showSidebar", { shortcut: "⌘\\" })}
            aria-label={k("action.showSidebar", { shortcut: "" })}
            onClick={() => ui.setLeftPanel("files")}
          >
            <Icon name="chevronRight" size={16} />
          </button>
        )}
        {ui.leftPanel !== "hidden" && (
          <aside
            className="left-sidebar"
            style={{ width: leftResize.displayWidth }}
          >
            <div
              className={`panel-resize-handle is-left${leftResize.resizing ? " is-active" : ""}`}
              role="separator"
              aria-orientation="vertical"
              aria-label={k("files.title")}
              title={k("files.title")}
              onPointerDown={leftResize.onPointerDown}
              onPointerMove={leftResize.onPointerMove}
              onPointerUp={leftResize.onPointerUp}
              onDoubleClick={leftResize.onDoubleClick}
            />
            <div className="sidebar-tabs">
              <button
                type="button"
                className={`sidebar-tab${leftTab === "files" ? " is-active" : ""}`}
                onClick={() => setLeftTab("files")}
              >
                {k("files.title")}
              </button>
              <button
                type="button"
                className={`sidebar-tab${leftTab === "outline" ? " is-active" : ""}`}
                onClick={() => setLeftTab("outline")}
              >
                {k("outline.title")}
              </button>
              <button
                type="button"
                className={`sidebar-tab${leftTab === "history" ? " is-active" : ""}`}
                title={k("history.title")}
                onClick={() => setLeftTab("history")}
              >
                {k("history.title")}
              </button>
              <button
                type="button"
                className="icon-btn"
                title={k("action.hideSidebar", { shortcut: "⌘\\" })}
                aria-label={k("action.hideSidebar", { shortcut: "" })}
                onClick={() => ui.setLeftPanel("hidden")}
              >
                <Icon name="chevronLeft" size={16} />
              </button>
            </div>
            {leftTab === "files" ? (
              <FileTree />
            ) : leftTab === "history" ? (
              <HistoryPanel />
            ) : (
              <Outline getSource={() => sourceRef.current} />
            )}
          </aside>
        )}

        <section className="center-pane">
          {toolbarVisible && viewMode !== "read" && (
            <EditorToolbar
              viewMode={viewMode}
              source={sourceRef}
              onInsertImage={() => void handleInsertImage()}
              onAiGenerate={() => {
                // Prime the AI panel to write a diagram instead of just
                // toggling the sidebar.
                useUi.getState().setAiDraft("/diagram ");
                ui.showToast(k("toast.diagramGenHint"));
              }}
            />
          )}
          <FindReplace
            getSource={() => sourceRef.current}
            isSourceMode={() => viewMode === "source" || viewMode === "split"}
            surface={viewMode}
          />

          {compareTarget && active ? (
            <DiffEditor
              oldText={compareTarget.content}
              newText={active.content}
              label={compareTarget.label}
              onClose={() => setCompareTarget(null)}
              onApply={(merged) => {
                void createSnapshot({
                  docKey: docKeyFor(active.path, active.id),
                  content: active.content,
                  source: "restore",
                  label: "对比合并前",
                });
                useWorkspace.getState().setContent(active.id, merged);
                setCompareTarget(null);
                ui.showToast(k("history.appliedSelection"));
              }}
              onUseAllOld={() => {
                void createSnapshot({
                  docKey: docKeyFor(active.path, active.id),
                  content: active.content,
                  source: "restore",
                  label: "恢复前状态",
                });
                useWorkspace.getState().setContent(active.id, compareTarget.content);
                setCompareTarget(null);
                ui.showToast(k("history.restored"));
              }}
            />
          ) : viewMode === "read" ? (
            <div className="editor-surface">
              {active ? (
                <MintEditor
                  key={`read-${active.id}`}
                  content={active.content}
                  editable={false}
                />
              ) : (
                noDocEmpty()
              )}
            </div>
          ) : viewMode === "split" ? (
            <div className="split-pane">
              <div className="split-col split-source">
                <div className="split-label">{k("mode.source")}</div>
                <div className="editor-surface">
                  {active ? (
                    <SourceEditor
                      ref={sourceRef}
                      value={active.content}
                      onChange={(v) => onContentChange(active.id, v)}
                      fontSize={settings.fontSize}
                      fontFamily={settings.fontFamily}
                      onScrollRatio={handleSourceScroll}
                    />
                  ) : (
                    noDocEmpty(true)
                  )}
                </div>
              </div>
              <div className="split-divider" />
              <div className="split-col split-preview">
                <div className="split-label">{k("mode.split")}</div>
                <div
                  className="editor-surface preview-surface"
                  ref={previewScrollRef}
                >
                  {active ? (
                    <MintEditor
                      key={`preview-${active.id}`}
                      content={previewContent}
                      editable={false}
                    />
                  ) : (
                    noDocEmpty(true)
                  )}
                </div>
              </div>
            </div>
          ) : viewMode === "source" ? (
            <div className="editor-surface">
              {active ? (
                <SourceEditor
                  ref={sourceRef}
                  value={active.content}
                  onChange={(v) => onContentChange(active.id, v)}
                  fontSize={settings.fontSize}
                  fontFamily={settings.fontFamily}
                />
              ) : (
                noDocEmpty()
              )}
            </div>
          ) : (
            <div className="editor-surface">
              {active ? (
                <MintEditor
                  key={active.id}
                  content={active.content}
                  onChange={(md) => onContentChange(active.id, md)}
                />
              ) : (
                noDocEmpty()
              )}
            </div>
          )}

          <footer className="status-bar">
            <span>{active?.name ?? "—"}</span>
            <span>
              {k("status.words", { words: ui.wordCount, chars: ui.charCount })}
            </span>
            <span>{k(MODE_LABEL[viewMode])}</span>
            <button
              type="button"
              className={`status-toggle${settings.autoSave ? " is-on" : ""}`}
              title={
                settings.autoSave
                  ? k("status.autoSaveOnHint")
                  : k("status.autoSaveOffHint")
              }
              onClick={() =>
                useSettings
                  .getState()
                  .setSetting("autoSave", !settings.autoSave)
              }
            >
              {settings.autoSave ? k("status.autoSaveOn") : k("status.autoSaveOff")}
            </button>
            <div className="status-style" ref={statusStyleRef}>
              <button
                type="button"
                className={`status-toggle status-eye${settings.eyeCare ? " is-on" : ""}`}
                title={
                  settings.eyeCare ? k("action.eyeCareOn") : k("action.eyeCareOff")
                }
                aria-label={k("settings.eyeCare")}
                onClick={() =>
                  useSettings
                    .getState()
                    .setSetting("eyeCare", !useSettings.getState().settings.eyeCare)
                }
              >
                <Icon name="eye" size={12} />
              </button>
              <button
                type="button"
                className={`status-toggle${settings.focusMode ? " is-on" : ""}`}
                title={k("action.focusOn", { shortcut: "F8" })}
                aria-label={k("act.viewFocusShort")}
                onClick={() =>
                  useSettings
                    .getState()
                    .setSetting("focusMode", !useSettings.getState().settings.focusMode)
                }
              >
                <Icon name="focus" size={12} />
              </button>
              <button
                type="button"
                className={`status-toggle${settings.typewriterMode ? " is-on" : ""}`}
                title={k("action.typewriter", { shortcut: "F9" })}
                aria-label={k("act.viewTypewriterShort")}
                onClick={() =>
                  useSettings
                    .getState()
                    .setSetting(
                      "typewriterMode",
                      !useSettings.getState().settings.typewriterMode,
                    )
                }
              >
                <Icon name="typewriter" size={12} />
              </button>
              <button
                type="button"
                className={`status-toggle${statusStyleOpen ? " is-on" : ""}`}
                title={k("settings.writingStyle")}
                aria-label={k("settings.writingStyle")}
                onClick={() => setStatusStyleOpen((v) => !v)}
              >
                {WRITING_STYLES.find((s) => s.id === settings.writingStyle)?.label ??
                  k("settings.writingStyle")}
                <Icon name="chevronDown" size={11} />
              </button>
              {statusStyleOpen && (
                <div className="status-style-menu" role="menu">
                  {WRITING_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="menuitem"
                      className={`status-style-item${
                        settings.writingStyle === s.id ? " is-active" : ""
                      }`}
                      onClick={() => {
                        useSettings.getState().setSetting("writingStyle", s.id);
                        setStatusStyleOpen(false);
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {exporting && <span>{k("status.exporting")}</span>}
          </footer>
        </section>

        <AiSidebar />
      </div>

      <SelectionAiToolbar />
      {boardEdit && (
      <WhiteboardEditor
        value={boardEdit.source}
        onClose={() => setBoardEdit(null)}
        onSave={(sceneJson) => {
          const ed = getLiveEditor();
          const mode = boardEdit?.mode ?? "insert";
          const block = JSON.stringify(JSON.parse(sceneJson));
          const ws = useWorkspace.getState();
          const active = ws.getActive();

          if (!ed && active) {
            // No live editor surface (source/split view) — rewrite the raw
            // content. Writing active.content back for replace used to be a
            // silent no-op that dropped every board edit.
            void createSnapshot({
              docKey: docKeyFor(active.path, active.id),
              content: active.content,
              source: "ai",
              label: "写入画板前",
            });
            if (mode === "replace" && boardEdit?.source) {
              const re = /```(excalidraw|draw|whiteboard)\n([\s\S]*?)\n```/g;
              let hit = false;
              let next = active.content.replace(re, (m, lang, body) => {
                if (!hit && body === boardEdit.source) {
                  hit = true;
                  return `\`\`\`${lang}\n${block}\n\`\`\``;
                }
                return m;
              });
              if (!hit) {
                // Source no longer matches (edited elsewhere) → last board wins.
                const all = [...active.content.matchAll(re)];
                const last = all[all.length - 1];
                if (last?.index != null) {
                  next =
                    active.content.slice(0, last.index) +
                    `\`\`\`${last[1]}\n${block}\n\`\`\`` +
                    active.content.slice(last.index + last[0].length);
                }
              }
              ws.setContent(active.id, next);
              return;
            }
            ws.setContent(
              active.id,
              `${active.content}\n\n\`\`\`excalidraw\n${block}\n\`\`\``,
            );
            return;
          }

          if (ed && mode === "insert") {
            // brand-new board from the slash menu — insert at the cursor
            ed
              .chain()
              .focus()
              .insertContent({
                type: "codeBlock",
                attrs: { language: "excalidraw" },
                content: [{ type: "text", text: block }],
              })
              .run();
          } else if (ed) {
            // Locate the exact block we opened. Positions shift when the doc
            // changes while the modal is open, so the captured pos is only a
            // hint — the opened source is the real identity.
            const isBoard = (n: { type: { name: string }; attrs: Record<string, unknown> }) =>
              n.type.name === "codeBlock" &&
              /^(excalidraw|draw|whiteboard)$/i.test(String(n.attrs.language || ""));
            const findBoard = (matchSource: string | null) => {
              let found = -1;
              ed.state.doc.descendants((n, pos) => {
                if (found < 0 && isBoard(n) && (matchSource == null || n.textContent === matchSource)) {
                  found = pos;
                }
                return true;
              });
              return found;
            };
            let targetPos = boardEdit?.source ? findBoard(boardEdit.source) : -1;
            if (targetPos < 0) {
              const hinted = boardEdit?.pos ?? -1;
              const node = hinted >= 0 ? ed.state.doc.nodeAt(hinted) : null;
              if (node && isBoard(node)) targetPos = hinted;
            }
            if (targetPos < 0) targetPos = findBoard(null);
            const node = targetPos >= 0 ? ed.state.doc.nodeAt(targetPos) : null;
            if (node && node.type.name === "codeBlock") {
              ed
                .chain()
                .focus()
                .command(({ tr }) => {
                  tr.insertText(block, targetPos + 1, targetPos + node.nodeSize - 1);
                  return true;
                })
                .run();
            } else {
              // nothing to update — append instead
              ed
                .chain()
                .focus()
                .insertContent({
                  type: "codeBlock",
                  attrs: { language: "excalidraw" },
                  content: [{ type: "text", text: block }],
                })
                .run();
            }
          }
          ui.showToast(k("toast.boardSaved"));
        }}
      />
      )}
      {importOpen && (
        <ImportDialog
          onClose={() => setImportOpen(false)}
          onImported={(result) => {
            const id = useWorkspace.getState().openNew();
            useWorkspace.getState().setContent(id, result.markdown);
            useWorkspace.getState().renameFile(id, `${result.title}.md`);
            setViewMode("write");
            void createSnapshot({
              docKey: `untitled:${id}`,
              content: result.markdown,
              source: "import",
              label: `导入 ${result.title}`,
            });
            ui.showToast(k("toast.imported", { title: result.title }));
          }}
        />
      )}
      <WebClipper
        open={clipOpen}
        onClose={() => setClipOpen(false)}
        onInsert={(md) => {
          const ed = getLiveEditor();
          const mode = useUi.getState().viewMode;
          if (ed && mode === "write") {
            ed.chain().focus().insertContentAt(ed.state.doc.content.size, `\n\n${md}`).run();
          } else {
            sourceRef.current?.insert(md);
          }
        }}
      />
      <ImageEditor
        source={imageEdit}
        onClose={() => setImageEdit(null)}
        onSave={async (bytes, src) => {
          const saved = await saveImageBytes(bytes, {
            filePath: src.filePath,
            ref: src.ref,
          });
          const ed = getLiveEditor();
          const pos = imageEditPos.current;
          if (ed && pos >= 0) {
            const node = ed.state.doc.nodeAt(pos);
            if (node) {
              ed
                .chain()
                .focus()
                .command(({ tr }) => {
                  tr.setNodeMarkup(pos, undefined, {
                    ...node.attrs,
                    src: saved.displayUrl,
                    ref: saved.ref,
                  });
                  return true;
                })
                .run();
            }
          }
          ui.showToast(k("toast.imageHostSaved"));
        }}
      />
      <HelpPanel open={helpOpen} onClose={() => setHelpOpen(false)} />
      <SettingsPage onOpenHelp={() => setHelpOpen(true)} />
      <UpdateBanner />
      {ui.toast && (
        <div className="toast">
          {ui.toast}
          {ui.toastAction && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                const act = ui.toastAction;
                ui.dismissToast();
                act?.run();
              }}
            >
              {ui.toastAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [locale, setLocale] = useState<LocaleId>(() => {
    const saved = localStorage.getItem("mintmd:locale") as LocaleId | null;
    return saved === "zh-CN" || saved === "en-US" ? saved : detectLocale();
  });
  useEffect(() => {
    setGlobalLocale(locale);
    try {
      localStorage.setItem("mintmd:locale", locale);
    } catch {
      /* ignore */
    }
  }, [locale]);
  return (
    <I18nProvider locale={locale} onLocaleChange={setLocale}>
      <AppInner />
    </I18nProvider>
  );
}
