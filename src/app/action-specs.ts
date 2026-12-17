import type { MessageKey } from "../i18n";
import type { Binding, ShortcutAction } from "./keymap";

/**
 * Catalog of every shortcut MintMD ships with (Typora-compatible defaults).
 * `run` is injected at bootstrap so this module stays UI-free.
 */
export interface ActionSpec {
  id: string;
  label: MessageKey;
  group: MessageKey;
  defaultBinding: Binding | null;
  description?: string;
}

export const ACTION_SPECS: ActionSpec[] = [
  // ---- 文件 ----
  { id: "file.new", label: "act.fileNew", group: "group.file", defaultBinding: "Mod+N" },
  { id: "file.open", label: "act.fileOpen", group: "group.file", defaultBinding: "Mod+O" },
  { id: "file.save", label: "act.fileSave", group: "group.file", defaultBinding: "Mod+S" },
  { id: "file.saveAs", label: "act.fileSaveAs", group: "group.file", defaultBinding: "Mod+Shift+S" },
  { id: "file.closeTab", label: "act.fileCloseTab", group: "group.file", defaultBinding: "Mod+W" },

  // ---- 编辑 ----
  { id: "edit.undo", label: "act.editUndo", group: "group.edit", defaultBinding: "Mod+Z" },
  { id: "edit.redo", label: "act.editRedo", group: "group.edit", defaultBinding: "Mod+Shift+Z" },
  { id: "edit.selectAll", label: "act.editSelectAll", group: "group.edit", defaultBinding: "Mod+A" },
  { id: "edit.find", label: "act.editFind", group: "group.edit", defaultBinding: "Mod+F" },
  // ⌘H is macOS's Hide App — ⌘⌥F is the standard find-and-replace chord.
  { id: "edit.replace", label: "act.editReplace", group: "group.edit", defaultBinding: "Mod+Alt+F" },

  // ---- 段落 / 标题 ----
  // Mod+0…9 are reserved by browsers (tab switch / zoom) — use Mod+Alt+…
  { id: "block.h1", label: "act.blockH1", group: "group.block", defaultBinding: "Mod+Alt+1" },
  { id: "block.h2", label: "act.blockH2", group: "group.block", defaultBinding: "Mod+Alt+2" },
  { id: "block.h3", label: "act.blockH3", group: "group.block", defaultBinding: "Mod+Alt+3" },
  { id: "block.h4", label: "act.blockH4", group: "group.block", defaultBinding: "Mod+Alt+4" },
  { id: "block.h5", label: "act.blockH5", group: "group.block", defaultBinding: "Mod+Alt+5" },
  { id: "block.h6", label: "act.blockH6", group: "group.block", defaultBinding: "Mod+Alt+6" },
  { id: "block.paragraph", label: "act.blockParagraph", group: "group.block", defaultBinding: "Mod+Alt+0" },
  { id: "block.quote", label: "act.blockQuote", group: "group.block", defaultBinding: "Mod+Shift+Q" },
  { id: "block.ul", label: "act.blockUl", group: "group.block", defaultBinding: "Mod+Shift+]" },
  { id: "block.ol", label: "act.blockOl", group: "group.block", defaultBinding: "Mod+Shift+[" },
  { id: "block.task", label: "act.blockTask", group: "group.block", defaultBinding: "Mod+Shift+X" },
  { id: "block.code", label: "act.blockCode", group: "group.block", defaultBinding: "Mod+Shift+K" },
  { id: "block.hr", label: "act.blockHr", group: "group.block", defaultBinding: "Mod+Shift+-" },

  // ---- 行内样式 ----
  { id: "mark.bold", label: "act.markBold", group: "group.mark", defaultBinding: "Mod+B" },
  { id: "mark.italic", label: "act.markItalic", group: "group.mark", defaultBinding: "Mod+I" },
  { id: "mark.underline", label: "act.markUnderline", group: "group.mark", defaultBinding: "Mod+U" },
  { id: "mark.strike", label: "act.markStrike", group: "group.mark", defaultBinding: "Alt+Shift+5" },
  { id: "mark.code", label: "act.markCode", group: "group.mark", defaultBinding: "Mod+E" },
  { id: "mark.highlight", label: "act.markHighlight", group: "group.mark", defaultBinding: "Mod+Shift+H" },
  { id: "mark.link", label: "act.markLink", group: "group.mark", defaultBinding: "Mod+K" },

  // ---- 插入 ----
  { id: "insert.image", label: "act.insertImage", group: "group.insert", defaultBinding: "Mod+Shift+I" },
  { id: "insert.table", label: "act.insertTable", group: "group.insert", defaultBinding: "Mod+T" },
  { id: "insert.mathInline", label: "act.insertMathInline", group: "group.insert", defaultBinding: "Mod+Shift+M" },
  { id: "insert.mathBlock", label: "act.insertMathBlock", group: "group.insert", defaultBinding: "Mod+Shift+B" },
  { id: "insert.diagram", label: "act.insertDiagram", group: "group.insert", defaultBinding: "Mod+Shift+D" },
  { id: "clip.webClip", label: "action.webClip", group: "group.insert", defaultBinding: "Mod+Shift+C" },

  // ---- 视图 ----
  { id: "view.read", label: "act.viewRead", group: "group.view", defaultBinding: "Mod+Shift+R" },
  { id: "view.write", label: "act.viewWrite", group: "group.view", defaultBinding: "Mod+Shift+E" },
  { id: "view.source", label: "act.viewSource", group: "group.view", defaultBinding: "Mod+Shift+P" },
  { id: "view.split", label: "act.viewSplit", group: "group.view", defaultBinding: "Mod+Shift+\\" },
  { id: "view.focus", label: "act.viewFocus", group: "group.view", defaultBinding: "F8" },
  { id: "view.typewriter", label: "act.viewTypewriter", group: "group.view", defaultBinding: "F9" },
  { id: "view.toolbar", label: "act.viewToolbar", group: "group.view", defaultBinding: "Mod+Shift+T" },
  { id: "view.sidebar", label: "act.viewSidebar", group: "group.view", defaultBinding: "Mod+\\" },
  { id: "view.ai", label: "act.viewAi", group: "group.view", defaultBinding: "Mod+J" },
];

export function specToAction(
  spec: ActionSpec,
  run: () => void,
): ShortcutAction {
  return {
    id: spec.id,
    label: spec.label,
    group: spec.group,
    defaultBinding: spec.defaultBinding,
    run,
  };
}
