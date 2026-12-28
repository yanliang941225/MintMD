import StarterKit from "@tiptap/starter-kit";
import { Extension } from "@tiptap/core";
import Link from "@tiptap/extension-link";
import { PortableImage } from "./portable-image";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import { Markdown } from "tiptap-markdown";
import { HighlightMark } from "./mint-highlight";
import { MathBlock } from "./math-block";
import { MathInline } from "./math-inline";
import { ActiveBlock } from "./active-block";
import { SlashCommands } from "./slash-extension";
import { DiagramCodeBlock } from "./diagram-code-block";
import { FindHighlight } from "./find-highlight";
import { TableCellDrag } from "./table-cell-drag";
import { t } from "../i18n";

/**
 * Escaping a block by typing: pressing Enter on an empty line inside a
 * quote drops back to a plain paragraph instead of dragging the quote
 * style into the next line. Backspace at the very start of an empty
 * quoted line does the same.
 */
const ExitEmptyBlock = Extension.create({
  name: "exitEmptyBlock",
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty) return false;
        const parent = $from.parent;
        if (parent.type.name !== "paragraph" || parent.content.size > 0) return false;
        if (!editor.isActive("blockquote")) return false;
        return editor.commands.clearNodes();
      },
      Backspace: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parentOffset !== 0) return false;
        const parent = $from.parent;
        if (parent.type.name !== "paragraph" || parent.content.size > 0) return false;
        if (!editor.isActive("blockquote")) return false;
        return editor.commands.clearNodes();
      },
    };
  },
});

export function createExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      codeBlock: false,
    }),
    DiagramCodeBlock,
    FindHighlight,
    TableCellDrag,
    Link.configure({
      openOnClick: false,
      autolink: true,
      HTMLAttributes: {
        rel: "noopener noreferrer",
        target: "_blank",
      },
    }),
    PortableImage.configure({
      inline: true,
      allowBase64: true,
    }),
    Placeholder.configure({
      placeholder: t("placeholder.editor"),
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({
      resizable: true,
      // A 5px handle on every column edge swallows clicks in the cell
      // padding and makes tables feel impossible to click into.
      handleWidth: 3,
      cellMinWidth: 80,
      // clicking the table selects it (move / delete as a block)
      allowTableNodeSelection: true,
    }),
    TableRow,
    TableCell,
    TableHeader,
    Underline,
    TextAlign.configure({
      types: ["heading", "paragraph"],
    }),
    HighlightMark,
    MathInline,
    MathBlock,
    ActiveBlock,
    SlashCommands,
    ExitEmptyBlock,
    Markdown.configure({
      html: true,
      linkify: true,
      breaks: false,
      tightLists: true,
      transformPastedText: true,
      // Keep false: serializing markdown on copy leaks #/**/- markers into
      // chat and documents. Plain copy is clean text + rich HTML instead.
      transformCopiedText: false,
    }),
  ];
}
