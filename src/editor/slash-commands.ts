import type { Editor, Range } from "@tiptap/core";
import { emitWhiteboardEdit } from "./whiteboard-bus";
import type { IconName } from "../ui/Icon";

/** A slash-menu entry. `run` receives the editor and the `/query` range to delete. */
export interface SlashCommand {
  id: string;
  /** i18n key for the visible title. */
  titleKey: string;
  /** i18n key for the one-line hint under the title. */
  hintKey: string;
  icon: IconName;
  /** Extra search terms (both languages) so filtering feels natural. */
  keywords: string[];
  /** Group label for visual clustering (i18n key). */
  groupKey: string;
  run: (editor: Editor, range: Range) => void;
}

/** Start a chain that clears the `/query` text and keeps focus. */
function clearRange(editor: Editor, range: Range) {
  return editor.chain().focus().deleteRange(range);
}

export const SLASH_COMMANDS: SlashCommand[] = [
  /* ---- headings ---- */
  ...([1, 2, 3, 4] as const).map((level) => ({
    id: `h${level}`,
    titleKey: `slash.h${level}` as const,
    hintKey: "slash.hHint" as const,
    icon: "outline" as IconName,
    keywords: [`h${level}`, `heading ${level}`, `标题${level}`, `${level}级标题`, "heading"],
    groupKey: "group.block" as const,
    run: (editor: Editor, range: Range) => {
      clearRange(editor, range)
        .setHeading({ level: level as 1 })
        .run();
    },
  })),
  {
    id: "paragraph",
    titleKey: "slash.paragraph",
    hintKey: "slash.paragraphHint",
    icon: "edit",
    keywords: ["p", "text", "paragraph", "正文", "段落"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).setParagraph().run();
    },
  },
  {
    id: "ul",
    titleKey: "slash.ul",
    hintKey: "slash.ulHint",
    icon: "listBullet",
    keywords: ["ul", "list", "bullet", "无序列表", "列表"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).toggleBulletList().run();
    },
  },
  {
    id: "ol",
    titleKey: "slash.ol",
    hintKey: "slash.olHint",
    icon: "listOrdered",
    keywords: ["ol", "ordered", "numbered", "有序列表", "编号"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).toggleOrderedList().run();
    },
  },
  {
    id: "task",
    titleKey: "slash.task",
    hintKey: "slash.taskHint",
    icon: "listTask",
    keywords: ["task", "todo", "checkbox", "任务", "待办"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).toggleTaskList().run();
    },
  },
  {
    id: "quote",
    titleKey: "slash.quote",
    hintKey: "slash.quoteHint",
    icon: "quote",
    keywords: ["quote", "blockquote", "引用"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).toggleBlockquote().run();
    },
  },
  {
    id: "code",
    titleKey: "slash.codeBlock",
    hintKey: "slash.codeBlockHint",
    icon: "codeBlock",
    keywords: ["code", "fence", "代码", "代码块"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).toggleCodeBlock().run();
    },
  },
  {
    id: "hr",
    titleKey: "slash.divider",
    hintKey: "slash.dividerHint",
    icon: "divider",
    keywords: ["hr", "rule", "divider", "分割线"],
    groupKey: "group.block",
    run: (editor, range) => {
      clearRange(editor, range).setHorizontalRule().run();
    },
  },

  /* ---- insert ---- */
  {
    id: "table",
    titleKey: "slash.table",
    hintKey: "slash.tableHint",
    icon: "table",
    keywords: ["table", "grid", "表格"],
    groupKey: "group.insert",
    run: (editor, range) => {
      clearRange(editor, range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: "image",
    titleKey: "slash.image",
    hintKey: "slash.imageHint",
    icon: "image",
    keywords: ["image", "picture", "photo", "图片", "插图"],
    groupKey: "group.insert",
    run: (editor, range) => {
      clearRange(editor, range).run();
      void (async () => {
        const { pickAndStoreImage } = await import("../lib/image-store");
        const stored = await pickAndStoreImage();
        if (!stored) return;
        editor
          .chain()
          .focus()
          .insertContent({
            type: "image",
            attrs: {
              src: stored.displayUrl,
              ref: stored.ref,
              alt: "image",
            },
          })
          .run();
      })();
    },
  },
  {
    id: "link",
    titleKey: "slash.link",
    hintKey: "slash.linkHint",
    icon: "link",
    keywords: ["link", "url", "链接"],
    groupKey: "group.insert",
    run: (editor, range) => {
      const url = window.prompt("链接地址", "https://");
      clearRange(editor, range).run();
      if (url) {
        editor.chain().focus().insertContent(`[${url}](${url})`).run();
      }
    },
  },
  {
    id: "mathInline",
    titleKey: "slash.formulaInline",
    hintKey: "slash.formulaInlineHint",
    icon: "formula",
    keywords: ["math", "latex", "formula", "公式", "行内公式"],
    groupKey: "group.insert",
    run: (editor, range) => {
      const tex = window.prompt("LaTeX 行内公式", "E = mc^2");
      clearRange(editor, range).run();
      if (tex !== null) {
        editor
          .chain()
          .focus()
          .insertContent({ type: "mathInline", attrs: { content: tex } })
          .run();
      }
    },
  },
  {
    id: "mathBlock",
    titleKey: "slash.formulaBlock",
    hintKey: "slash.formulaBlockHint",
    icon: "formulaBlock",
    keywords: ["math", "latex", "block", "公式块", "块级公式"],
    groupKey: "group.insert",
    run: (editor, range) => {
      clearRange(editor, range)
        .insertContent({
          type: "mathBlock",
          attrs: { content: "" },
        })
        .run();
    },
  },
  {
    id: "mermaid",
    titleKey: "slash.mermaid",
    hintKey: "slash.mermaidHint",
    icon: "chart",
    keywords: ["mermaid", "diagram", "flow", "graph", "流程图", "时序图", "图形"],
    groupKey: "group.insert",
    run: (editor, range) => {
      clearRange(editor, range)
        .insertContent({
          type: "codeBlock",
          attrs: { language: "mermaid" },
          content: [{ type: "text", text: "graph TD\n  A[开始] --> B[结束]" }],
        })
        .run();
    },
  },
  {
    id: "echarts",
    titleKey: "slash.echarts",
    hintKey: "slash.echartsHint",
    icon: "chart",
    keywords: ["chart", "echarts", "bar", "pie", "图表", "柱状图", "饼图"],
    groupKey: "group.insert",
    run: (editor, range) => {
      clearRange(editor, range)
        .insertContent({
          type: "codeBlock",
          attrs: { language: "echarts-bar" },
          content: [
            {
              type: "text",
              text: '{"title":{"text":"示例"},"xAxis":{"data":["A","B","C"]},"yAxis":{},"series":[{"type":"bar","data":[120,200,150]}]}',
            },
          ],
        })
        .run();
    },
  },
  {
    id: "whiteboard",
    titleKey: "slash.whiteboard",
    hintKey: "slash.whiteboardHint",
    icon: "draw",
    keywords: ["draw", "whiteboard", "excalidraw", "sketch", "画板", "画图", "手绘", "拖拽"],
    groupKey: "group.insert",
    run: (editor, range) => {
      clearRange(editor, range)
        .insertContent({
          type: "codeBlock",
          attrs: { language: "excalidraw" },
          content: [
            {
              type: "text",
              text: '{"type":"excalidraw","version":2,"elements":[],"appState":{"viewBackgroundColor":"#ffffff"},"files":{}}',
            },
          ],
        })
        .run();
      // open the visual editor right away
      window.setTimeout(() => {
        emitWhiteboardEdit({ language: "excalidraw", source: "", pos: -1 });
      }, 60);
    },
  },
  {
    id: "date",
    titleKey: "slash.date",
    hintKey: "slash.dateHint",
    icon: "fileNew",
    keywords: ["date", "today", "时间", "日期", "今天"],
    groupKey: "group.insert",
    run: (editor, range) => {
      const d = new Date();
      const text = d.toLocaleDateString();
      clearRange(editor, range).insertContent(text).run();
    },
  },
];

/** Filter by title, hint and keywords; groups stay in definition order. */
export function filterSlashCommands(query: string): SlashCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter((c) => {
    const hay = [c.id, ...c.keywords].join(" ").toLowerCase();
    return hay.includes(q);
  });
}
