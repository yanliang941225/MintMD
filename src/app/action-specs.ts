import type { Binding, ShortcutAction } from "./keymap";

/**
 * Catalog of every shortcut MintMD ships with (Typora-compatible defaults).
 * `run` is injected at bootstrap so this module stays UI-free.
 */
export interface ActionSpec {
  id: string;
  label: string;
  group: string;
  defaultBinding: Binding | null;
  description?: string;
}

export const ACTION_SPECS: ActionSpec[] = [
  // ---- 文件 ----
  { id: "file.new", label: "新建文档", group: "文件", defaultBinding: "Mod+N" },
  { id: "file.open", label: "打开…", group: "文件", defaultBinding: "Mod+O" },
  { id: "file.save", label: "保存", group: "文件", defaultBinding: "Mod+S" },
  { id: "file.saveAs", label: "另存为…", group: "文件", defaultBinding: "Mod+Shift+S" },

  // ---- 编辑 ----
  { id: "edit.undo", label: "撤销", group: "编辑", defaultBinding: "Mod+Z" },
  { id: "edit.redo", label: "重做", group: "编辑", defaultBinding: "Mod+Shift+Z" },
  { id: "edit.find", label: "查找", group: "编辑", defaultBinding: "Mod+F" },
  { id: "edit.replace", label: "替换", group: "编辑", defaultBinding: "Mod+H" },

  // ---- 段落 / 标题 ----
  { id: "block.h1", label: "一级标题", group: "标题与段落", defaultBinding: "Mod+1" },
  { id: "block.h2", label: "二级标题", group: "标题与段落", defaultBinding: "Mod+2" },
  { id: "block.h3", label: "三级标题", group: "标题与段落", defaultBinding: "Mod+3" },
  { id: "block.h4", label: "四级标题", group: "标题与段落", defaultBinding: "Mod+4" },
  { id: "block.h5", label: "五级标题", group: "标题与段落", defaultBinding: "Mod+5" },
  { id: "block.h6", label: "六级标题", group: "标题与段落", defaultBinding: "Mod+6" },
  { id: "block.paragraph", label: "正文段落", group: "标题与段落", defaultBinding: "Mod+0" },
  { id: "block.quote", label: "引用", group: "标题与段落", defaultBinding: "Mod+Shift+Q" },
  { id: "block.ul", label: "无序列表", group: "标题与段落", defaultBinding: "Mod+Shift+]" },
  { id: "block.ol", label: "有序列表", group: "标题与段落", defaultBinding: "Mod+Shift+[" },
  { id: "block.task", label: "任务列表", group: "标题与段落", defaultBinding: "Mod+Shift+X" },
  { id: "block.code", label: "代码块", group: "标题与段落", defaultBinding: "Mod+Shift+K" },
  { id: "block.hr", label: "分割线", group: "标题与段落", defaultBinding: "Mod+Shift+-" },

  // ---- 行内样式 ----
  { id: "mark.bold", label: "加粗", group: "行内样式", defaultBinding: "Mod+B" },
  { id: "mark.italic", label: "斜体", group: "行内样式", defaultBinding: "Mod+I" },
  { id: "mark.underline", label: "下划线", group: "行内样式", defaultBinding: "Mod+U" },
  { id: "mark.strike", label: "删除线", group: "行内样式", defaultBinding: "Alt+Shift+5" },
  { id: "mark.code", label: "行内代码", group: "行内样式", defaultBinding: "Mod+E" },
  { id: "mark.highlight", label: "高亮", group: "行内样式", defaultBinding: "Mod+Shift+H" },
  { id: "mark.link", label: "链接", group: "行内样式", defaultBinding: "Mod+K" },

  // ---- 插入 ----
  { id: "insert.image", label: "插入图片", group: "插入", defaultBinding: "Mod+Shift+I" },
  { id: "insert.table", label: "插入表格", group: "插入", defaultBinding: "Mod+T" },
  { id: "insert.mathInline", label: "行内公式", group: "插入", defaultBinding: "Mod+Shift+M" },
  { id: "insert.mathBlock", label: "公式块", group: "插入", defaultBinding: "Mod+Shift+B" },
  { id: "insert.diagram", label: "插入图形（Mermaid）", group: "插入", defaultBinding: "Mod+Shift+D" },

  // ---- 视图 ----
  { id: "view.write", label: "写作模式", group: "视图", defaultBinding: "Mod+Shift+E" },
  { id: "view.source", label: "源码模式", group: "视图", defaultBinding: "Mod+Shift+P" },
  { id: "view.split", label: "分栏模式", group: "视图", defaultBinding: "Mod+Shift+\\" },
  { id: "view.focus", label: "专注模式", group: "视图", defaultBinding: "F8" },
  { id: "view.typewriter", label: "打字机模式", group: "视图", defaultBinding: "F9" },
  { id: "view.toolbar", label: "显示/隐藏工具栏", group: "视图", defaultBinding: "Mod+Shift+T" },
  { id: "view.sidebar", label: "显示/隐藏侧栏", group: "视图", defaultBinding: "Mod+\\" },
  { id: "view.ai", label: "AI 助手", group: "视图", defaultBinding: "Mod+J" },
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
