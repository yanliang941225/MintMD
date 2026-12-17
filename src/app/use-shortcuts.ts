import { useEffect, useMemo, useRef } from "react";
import {
  createMatcher,
  matchEvent,
  registerActions,
  type KeymapOverrides,
  type ShortcutAction,
} from "./keymap";
import { ACTION_SPECS, specToAction } from "./action-specs";
import { getLiveEditor } from "../editor/bridge";
import type { SourceEditorHandle } from "../editor/SourceEditor";
import type { ViewMode } from "../types";

export interface ShortcutHandlers {
  newDoc: () => void;
  openDoc: () => void;
  save: () => void;
  saveAs: () => void;
  closeTab: () => void;
  find: () => void;
  replace: () => void;
  setViewMode: (m: ViewMode) => void;
  toggleFocus: () => void;
  toggleTypewriter: () => void;
  toggleToolbar: () => void;
  toggleSidebar: () => void;
  toggleAi: () => void;
  insertImage: () => void;
  openClipper: () => void;
  getSource: () => SourceEditorHandle | null;
  /** True when the editable surface is markdown source (源码/分栏). */
  isSourceMode: () => boolean;
}

function sourceLineOp(
  handle: SourceEditorHandle,
  kind: "h" | "quote" | "ul" | "ol" | "task" | "code" | "hr" | "p",
  level?: number,
) {
  switch (kind) {
    case "h":
      handle.linePrefix(level ? "#".repeat(level) + " " : "# ");
      break;
    case "p":
      handle.linePrefix("");
      break;
    case "quote":
      handle.linePrefix("> ");
      break;
    case "ul":
      handle.linePrefix("- ");
      break;
    case "ol":
      handle.linePrefix("1. ");
      break;
    case "task":
      handle.linePrefix("- [ ] ");
      break;
    case "code":
      handle.insert("```\n\n```");
      break;
    case "hr":
      handle.insert("---");
      break;
  }
}

function runOnEditor(fn: (ed: NonNullable<ReturnType<typeof getLiveEditor>>) => void) {
  const ed = getLiveEditor();
  if (ed) fn(ed);
}

/**
 * Register every shortcut action and bind a global keydown listener.
 * Call once from App with stable handler refs.
 */
export function useShortcuts(handlers: ShortcutHandlers, overrides: KeymapOverrides) {
  const ref = useRef(handlers);
  ref.current = handlers;

  const matcher = useMemo(() => createMatcher(overrides), [overrides]);

  useEffect(() => {
    const h = ref.current;
    const actions: ShortcutAction[] = ACTION_SPECS.map((spec) =>
      specToAction(spec, () => {
        const src = h.getSource();
        const sourceMode = h.isSourceMode();

        // --- file / view ---
        switch (spec.id) {
          case "file.new":
            return h.newDoc();
          case "file.open":
            return h.openDoc();
          case "file.save":
            return h.save();
          case "file.saveAs":
            return h.saveAs();
          case "file.closeTab":
            return h.closeTab();
          case "edit.find":
            return h.find();
          case "edit.replace":
            return h.replace();
          case "view.read":
            return h.setViewMode("read");
          case "view.write":
            return h.setViewMode("write");
          case "view.source":
            return h.setViewMode(sourceMode && spec.id === "view.source" ? "write" : "source");
          case "view.split":
            return h.setViewMode("split");
          case "view.focus":
            return h.toggleFocus();
          case "view.typewriter":
            return h.toggleTypewriter();
          case "view.toolbar":
            return h.toggleToolbar();
          case "view.sidebar":
            return h.toggleSidebar();
          case "view.ai":
            return h.toggleAi();
          case "insert.image":
            return h.insertImage();
          case "clip.webClip":
            return h.openClipper();
        }

        // --- undo / redo ---
        if (spec.id === "edit.undo") {
          if (sourceMode && src) {
            src.undo();
            return;
          }
          return runOnEditor((ed) => ed.chain().focus().undo().run());
        }
        if (spec.id === "edit.redo") {
          if (sourceMode && src) {
            src.redo();
            return;
          }
          return runOnEditor((ed) => ed.chain().focus().redo().run());
        }
        if (spec.id === "edit.selectAll") {
          // Source textarea / plain input: let the native select-all run.
          if (sourceMode && src) return;
          return runOnEditor((ed) => ed.chain().focus().selectAll().run());
        }

        // --- headings / blocks ---
        const headingLevel: Record<string, number> = {
          "block.h1": 1,
          "block.h2": 2,
          "block.h3": 3,
          "block.h4": 4,
          "block.h5": 5,
          "block.h6": 6,
        };
        if (spec.id in headingLevel) {
          const lvl = headingLevel[spec.id];
          if (sourceMode && src) return sourceLineOp(src, "h", lvl);
          return runOnEditor((ed) =>
            ed.chain().focus().toggleHeading({ level: lvl as 1 }).run(),
          );
        }
        if (spec.id === "block.paragraph") {
          if (sourceMode && src) return sourceLineOp(src, "p");
          return runOnEditor((ed) => ed.chain().focus().setParagraph().run());
        }
        if (spec.id === "block.quote") {
          if (sourceMode && src) return sourceLineOp(src, "quote");
          return runOnEditor((ed) => ed.chain().focus().toggleBlockquote().run());
        }
        if (spec.id === "block.ul") {
          if (sourceMode && src) return sourceLineOp(src, "ul");
          return runOnEditor((ed) => ed.chain().focus().toggleBulletList().run());
        }
        if (spec.id === "block.ol") {
          if (sourceMode && src) return sourceLineOp(src, "ol");
          return runOnEditor((ed) => ed.chain().focus().toggleOrderedList().run());
        }
        if (spec.id === "block.task") {
          if (sourceMode && src) return sourceLineOp(src, "task");
          return runOnEditor((ed) => ed.chain().focus().toggleTaskList().run());
        }
        if (spec.id === "block.code") {
          if (sourceMode && src) return sourceLineOp(src, "code");
          return runOnEditor((ed) => ed.chain().focus().toggleCodeBlock().run());
        }
        if (spec.id === "block.hr") {
          if (sourceMode && src) return sourceLineOp(src, "hr");
          return runOnEditor((ed) => ed.chain().focus().setHorizontalRule().run());
        }

        // --- inline marks ---
        const markCmd: Record<string, string> = {
          "mark.bold": "toggleBold",
          "mark.italic": "toggleItalic",
          "mark.underline": "toggleUnderline",
          "mark.strike": "toggleStrike",
          "mark.code": "toggleCode",
          "mark.highlight": "toggleMintHighlight",
        };
        if (spec.id in markCmd) {
          const wrap: Record<string, [string, string]> = {
            "mark.bold": ["**", "**"],
            "mark.italic": ["*", "*"],
            "mark.underline": ["<u>", "</u>"],
            "mark.strike": ["~~", "~~"],
            "mark.code": ["`", "`"],
            "mark.highlight": ["==", "=="],
          };
          if (sourceMode && src) {
            const [a, b] = wrap[spec.id];
            src.wrap(a, b, "");
            return;
          }
          return runOnEditor((ed) => {
            const chain = ed.chain().focus() as unknown as Record<
              string,
              () => { run: () => void }
            >;
            chain[markCmd[spec.id]]().run();
          });
        }
        if (spec.id === "mark.link") {
          const liveEd = getLiveEditor();
          const prev =
            !sourceMode && liveEd
              ? (liveEd.getAttributes("link").href as string | undefined)
              : undefined;
          void (async () => {
            const { promptDlg } = await import("../lib/dialogs");
            const url = await promptDlg(
              "链接地址",
              sourceMode ? "https://" : prev || "https://",
            );
            if (url === null) return;
            if (sourceMode && src) {
              src.wrap("[", `](${url})`, "链接文字");
              return;
            }
            const ed = getLiveEditor();
            if (!ed) return;
            if (url === "") {
              ed.chain().focus().extendMarkRange("link").unsetLink().run();
              return;
            }
            ed.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
          })();
          return;
        }

        // --- inserts ---
        if (spec.id === "insert.table") {
          const md = "| 列1 | 列2 | 列3 |\n| --- | --- | --- |\n|  |  |  |";
          if (sourceMode && src) return src.insert(md);
          return runOnEditor((ed) =>
            ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
          );
        }
        if (spec.id === "insert.mathInline") {
          if (sourceMode && src) return src.wrap("$", "$", "E = mc^2");
          return runOnEditor((ed) =>
            ed.chain().focus().insertContent({ type: "mathInline", attrs: { content: "E = mc^2" } }).run(),
          );
        }
        if (spec.id === "insert.mathBlock") {
          if (sourceMode && src) return src.insert("$$\n\n$$");
          return runOnEditor((ed) =>
            ed.chain().focus().insertContent({ type: "mathBlock", attrs: { content: "" } }).run(),
          );
        }
        if (spec.id === "insert.diagram") {
          const tpl = "```mermaid\ngraph TD\n  A[开始] --> B[结束]\n```";
          if (sourceMode && src) return src.insert(tpl);
          return runOnEditor((ed) =>
            ed.chain().focus().insertContent({
              type: "codeBlock",
              attrs: { language: "mermaid" },
              content: [{ type: "text", text: "graph TD\n  A[开始] --> B[结束]" }],
            }).run(),
          );
        }
      }),
    );
    registerActions(actions);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Never hijack plain typing or when a modal input is focused
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const editable =
        tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      // Global modifiers (Mod+…) are OK even in inputs except bare-modifier combos
      const action = matchEvent(e, overrides);
      if (!action) return;
      // Let native undo/redo/select-all work in plain text fields. Only the
      // rich editor (ProseMirror contenteditable) keeps its own select-all;
      // the source editor and textareas living inside the doc (diagram
      // source) are plain text fields where native select-all is right —
      // routing them to runOnEditor was a dead end in source mode (no live
      // TipTap instance) and selected the whole doc from a diagram textarea.
      const inRichEditor =
        !!target?.closest(".mint-prose") && !!target?.isContentEditable;
      if (
        editable &&
        (action.id === "edit.undo" || action.id === "edit.redo" || action.id === "edit.selectAll") &&
        !inRichEditor
      ) {
        return;
      }
      // Capture phase + stopPropagation: TipTap registers its own shortcuts
      // for bold/italic/… — running both toggles twice and looks "dead".
      e.preventDefault();
      e.stopPropagation();
      action.run();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [overrides, matcher]);

  return matcher;
}
