import { useCallback, useEffect, useRef, useState } from "react";
import { MintEditor, editorToMarkdown } from "./editor/MintEditor";
import {
  SourceEditor,
  type SourceEditorHandle,
} from "./editor/SourceEditor";
import { EditorToolbar } from "./editor/EditorToolbar";
import { ViewModeSwitch } from "./editor/ViewModeSwitch";
import { getLiveEditor } from "./editor/bridge";
import { FileTree } from "./panels/FileTree";
import { Outline } from "./panels/Outline";
import { FindReplace } from "./panels/FindReplace";
import { AiSidebar } from "./panels/AiSidebar";
import { SettingsPage } from "./panels/SettingsPage";
import { SelectionAiToolbar } from "./panels/SelectionAiToolbar";
import { useSettings } from "./stores/settings";
import { useWorkspace } from "./stores/workspace";
import { useUi } from "./stores/ui";
import { isTauri } from "./lib/tauri";
import { exportDocument } from "./export/export";
import { pickAndStoreImage, saveImageBytes } from "./lib/image-store";
import {
  onImageEditRequest,
  type ImageEditRequest,
} from "./editor/portable-image";
import {
  ImageEditor,
  type ImageEditorSource,
} from "./panels/ImageEditor";
import { WebClipper } from "./panels/WebClipper";
import { Icon } from "./ui/Icon";
import type { ViewMode } from "./types";
import { useShortcuts } from "./app/use-shortcuts";

const MODE_LABEL: Record<ViewMode, string> = {
  write: "写作",
  source: "源码",
  split: "分栏",
};

export default function App() {
  const initSettings = useSettings((s) => s.init);
  const settings = useSettings((s) => s.settings);
  const resolvedTheme = useSettings((s) => s.resolvedTheme);
  const ws = useWorkspace();
  const ui = useUi();
  const [leftTab, setLeftTab] = useState<"files" | "outline">("files");
  const [exporting, setExporting] = useState(false);
  const saveTimers = useRef<Map<string, number>>(new Map());
  const sourceRef = useRef<SourceEditorHandle>(null);
  const [imageEdit, setImageEdit] = useState<ImageEditorSource | null>(null);
  const [clipOpen, setClipOpen] = useState(false);
  const imageEditPos = useRef<number>(-1);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);
  const [previewContent, setPreviewContent] = useState("");

  const active = ws.getActive();
  const viewMode = settings.viewMode;
  const toolbarVisible = settings.toolbarVisible;

  const setViewMode = (mode: ViewMode) => {
    useSettings.getState().setSetting("viewMode", mode);
    useUi.getState().setViewMode(mode);
  };

  useEffect(() => {
    void initSettings().then(() => {
      useUi
        .getState()
        .setViewMode(useSettings.getState().settings.viewMode);
    });
  }, [initSettings]);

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

  // Open a blank document on first launch (guard StrictMode double-run)
  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    if (useWorkspace.getState().files.length === 0) {
      useWorkspace.getState().openNew();
    }
  }, []);

  const onContentChange = useCallback((id: string, md: string) => {
    const { files } = useWorkspace.getState();
    const current = files.find((f) => f.id === id);
    if (current && current.content !== md) {
      useWorkspace.getState().setContent(id, md);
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

  // Keep the status-bar counts honest while editing source (split/源码).
  // `setCounts` is a stable zustand action — never depend on the `ui` object
  // itself, or the store write re-triggers this effect forever.
  const setCounts = useUi((s) => s.setCounts);
  useEffect(() => {
    if (viewMode === "write" || !active) return;
    const text = active.content.replace(/```[\s\S]*?```/g, " ");
    const latin = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
    const cjk = text.match(/[぀-ヿ一-鿿]/g)?.length ?? 0;
    const chars = text.replace(/\s/g, "").length;
    setCounts(latin + cjk, chars);
  }, [viewMode, active?.id, active?.content, setCounts]);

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
    ui.showToast(`图片已保存 → ${stored.ref}`);
  }, [viewMode, ui]);

  // Keyboard shortcuts — data-driven registry (editable in Settings)
  useShortcuts(
    {
      newDoc: () => ws.openNew(),
      openDoc: () => void handleOpen(),
      save: () => void handleSave(),
      saveAs: () => void handleSaveAs(),
      find: () => ui.setFindOpen(true),
      replace: () => ui.setFindOpen(true),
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
      getSource: () => sourceRef.current,
      isSourceMode: () => useUi.getState().viewMode !== "write",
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
    ui.showToast(ok ? "已保存" : "保存失败");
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
      ui.showToast("已下载");
      return;
    }
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({
      title: "另存为",
      defaultPath: file.name || "untitled.md",
      filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
    });
    if (!path) return;
    const ok = await ws.saveFileAs(file.id, path);
    ui.showToast(ok ? "已保存" : "保存失败");
  };

  const handleOpen = async () => {
    if (!isTauri()) return;
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      title: "打开文件",
      filters: [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }],
    });
    if (typeof path === "string") await ws.openPath(path);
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
      ui.showToast(`已导出 ${format.toUpperCase()}`);
    } catch (e) {
      ui.showToast(`导出失败：${e}`);
    } finally {
      setExporting(false);
    }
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
          <button type="button" className="menu-btn" onClick={() => ws.openNew()}>
            新建
          </button>
          <button type="button" className="menu-btn" onClick={() => void handleOpen()}>
            打开
          </button>
          <button type="button" className="menu-btn" onClick={() => void handleSave()}>
            保存
          </button>
          <button type="button" className="menu-btn" onClick={() => setClipOpen(true)}>
            网页剪藏
          </button>
          <div className="menu-dropdown">
            <button type="button" className="menu-btn">
              导出 ▾
            </button>
            <div className="menu-dropdown-content">
              <button type="button" onClick={() => void handleExport("md")}>
                Markdown
              </button>
              <button type="button" onClick={() => void handleExport("html")}>
                HTML
              </button>
              <button type="button" onClick={() => void handleExport("pdf")}>
                PDF
              </button>
              <button type="button" onClick={() => void handleExport("docx")}>
                Word (.doc)
              </button>
            </div>
          </div>
        </nav>

        <div className="titlebar-tabs">
          {ws.files.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`tab${f.id === ws.activeId ? " is-active" : ""}`}
              onClick={() => ws.setActive(f.id)}
            >
              <span className="tab-name">
                {f.dirty ? "● " : ""}
                {f.name}
              </span>
              <span
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  void ws.closeFile(f.id);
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
            title={toolbarVisible ? "隐藏工具栏 ⌘⇧T" : "显示工具栏 ⌘⇧T"}
            aria-label="切换工具栏"
            onClick={() =>
              useSettings
                .getState()
                .setSetting("toolbarVisible", !toolbarVisible)
            }
          >
            <Icon name="toolbar" size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn${settings.focusMode ? " is-on" : ""}`}
            title="专注模式 F8（其余段落变淡）"
            aria-label="专注模式"
            onClick={() =>
              useSettings
                .getState()
                .setSetting("focusMode", !useSettings.getState().settings.focusMode)
            }
          >
            <Icon name="focus" size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn${settings.typewriterMode ? " is-on" : ""}`}
            title="打字机模式 F9（当前行居中）"
            aria-label="打字机模式"
            onClick={() =>
              useSettings
                .getState()
                .setSetting(
                  "typewriterMode",
                  !useSettings.getState().settings.typewriterMode,
                )
            }
          >
            <Icon name="typewriter" size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="查找 ⌘F"
            aria-label="查找"
            onClick={() => ui.setFindOpen(true)}
          >
            <Icon name="search" size={16} />
          </button>
          <button
            type="button"
            className="ai-cta-btn"
            title="AI 助手 ⌘J"
            aria-label="AI 助手"
            onClick={() => ui.toggleAi()}
          >
            <Icon name="ai" size={15} /> AI
          </button>
          <button
            type="button"
            className="icon-btn"
            title={resolvedTheme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
            aria-label="切换主题"
            onClick={toggleTheme}
          >
            <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="设置"
            aria-label="设置"
            onClick={() => ui.setSettingsOpen(true)}
          >
            <Icon name="settings" size={16} />
          </button>
        </div>
      </header>

      <div className="app-body">
        {ui.leftPanel !== "hidden" && (
          <aside className="left-sidebar" style={{ width: settings.sidebarWidth }}>
            <div className="sidebar-tabs">
              <button
                type="button"
                className={`sidebar-tab${leftTab === "files" ? " is-active" : ""}`}
                onClick={() => setLeftTab("files")}
              >
                文件
              </button>
              <button
                type="button"
                className={`sidebar-tab${leftTab === "outline" ? " is-active" : ""}`}
                onClick={() => setLeftTab("outline")}
              >
                大纲
              </button>
              <button
                type="button"
                className="icon-btn"
                title="隐藏侧栏 ⌘\"
                aria-label="隐藏侧栏"
                onClick={() => ui.setLeftPanel("hidden")}
              >
                <Icon name="chevronLeft" size={16} />
              </button>
            </div>
            {leftTab === "files" ? <FileTree /> : <Outline />}
          </aside>
        )}

        <section className="center-pane">
          {toolbarVisible && (
            <EditorToolbar
              viewMode={viewMode}
              source={sourceRef}
              onInsertImage={() => void handleInsertImage()}
              onAiGenerate={() => {
                ui.toggleAi();
                ui.showToast("告诉 AI 你想要什么图，它会直接插入文档");
              }}
            />
          )}
          <FindReplace />

          {viewMode === "split" ? (
            <div className="split-pane">
              <div className="split-col split-source">
                <div className="split-label">源码</div>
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
                    <div className="app-hint">没有打开的文档</div>
                  )}
                </div>
              </div>
              <div className="split-divider" />
              <div className="split-col split-preview">
                <div className="split-label">预览</div>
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
                    <div className="app-hint">没有打开的文档</div>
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
                <div className="app-hint">没有打开的文档</div>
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
                <div className="app-hint">没有打开的文档</div>
              )}
            </div>
          )}

          <footer className="status-bar">
            <span>{active?.name ?? "—"}</span>
            <span>
              {ui.wordCount} 词 · {ui.charCount} 字
            </span>
            <span>{MODE_LABEL[viewMode]}</span>
            <button
              type="button"
              className={`status-toggle${settings.autoSave ? " is-on" : ""}`}
              title={
                settings.autoSave
                  ? "自动保存已开启（点击关闭，改动会提示保存）"
                  : "自动保存已关闭（点击开启）"
              }
              onClick={() =>
                useSettings
                  .getState()
                  .setSetting("autoSave", !settings.autoSave)
              }
            >
              {settings.autoSave ? "自动保存:开" : "自动保存:关"}
            </button>
            {exporting && <span>导出中…</span>}
          </footer>
        </section>

        <AiSidebar />
      </div>

      <SelectionAiToolbar />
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
          ui.showToast("图片已保存");
        }}
      />
      <SettingsPage />
      {ui.toast && <div className="toast">{ui.toast}</div>}
    </div>
  );
}
