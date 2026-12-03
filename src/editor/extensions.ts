import StarterKit from "@tiptap/starter-kit";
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
import { t } from "../i18n";

export function createExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      codeBlock: false,
    }),
    DiagramCodeBlock,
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
    Table.configure({ resizable: true }),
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
    Markdown.configure({
      html: true,
      linkify: true,
      breaks: false,
      tightLists: true,
      transformPastedText: true,
      transformCopiedText: true,
    }),
  ];
}
