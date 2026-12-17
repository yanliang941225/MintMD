import { useEffect, useRef } from "react";
import { Editor, EditorContent, useEditor } from "@tiptap/react";
import { useI18n } from "../i18n";
import { createExtensions } from "./extensions";
import { postprocessMarkdown, preprocessMarkdown } from "./markdown-io";
import { setLiveEditor, setMountedEditor } from "./bridge";
import { LocalImageAssets, resolveImageSrcs } from "./image-assets";
import { ensureActiveDocPath } from "../lib/doc-actions";
import { isTauri } from "../lib/tauri";
import { useSettings } from "../stores/settings";
import { useWorkspace } from "../stores/workspace";
import { useUi } from "../stores/ui";

export function editorToMarkdown(editor: Editor): string {
  const raw = (
    editor.storage as unknown as { markdown: { getMarkdown(): string } }
  ).markdown.getMarkdown();
  return postprocessMarkdown(raw);
}

export function loadMarkdownInto(editor: Editor, md: string) {
  editor.commands.setContent(preprocessMarkdown(md), false);
  // Rewrite portable image refs → webview-renderable src
  void resolveImageSrcs(
    editor.view,
    useWorkspace.getState().getActive()?.path ?? null,
  );
}

function countWords(text: string): { words: number; chars: number } {
  const chars = text.replace(/\s/g, "").length;
  const latin = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
  const cjk = text.match(/[぀-ヿ一-鿿]/g)?.length ?? 0;
  return { words: latin + cjk, chars };
}

function extractOutline(editor: Editor) {
  const items: { id: string; level: number; text: string; pos: number }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      items.push({
        id: `h-${pos}`,
        level: node.attrs.level as number,
        text: node.textContent,
        pos,
      });
    }
  });
  return items;
}

export interface MintEditorProps {
  content: string;
  onChange?: (markdown: string) => void;
  /** Read-only preview (分栏右侧). */
  editable?: boolean;
  /** Report scroll ratio 0..1 for split-view sync. */
  onScrollRatio?: (ratio: number) => void;
}

export function MintEditor({ content, onChange, editable = true, onScrollRatio }: MintEditorProps) {
  const { t } = useI18n();
  const settings = useSettings((s) => s.settings);
  const setCounts = useUi((s) => s.setCounts);
  const setOutline = useUi((s) => s.setOutline);
  const focusMode = settings.focusMode;
  const typewriterMode = settings.typewriterMode;
  const lastExternal = useRef(content);

  const editor = useEditor({
    extensions: [
      ...createExtensions(),
      LocalImageAssets.configure({
        getDocPath: () => useWorkspace.getState().getActive()?.path ?? null,
        ensureDocPath: () => ensureActiveDocPath(),
        onImageStored: (ref, filePath) => {
          const short = filePath.split(/[/\\]/).pop() ?? "image";
          useUi
            .getState()
            .showToast(isTauri() ? t("toast.imageSaved", { ref }) : `${t("toast.imageInserted")} · ${short}`);
        },
        onImageError: (message) => {
          useUi.getState().showToast(t("toast.imageSaveFailed", { error: message }));
        },
      }),
    ],
    content: preprocessMarkdown(content),
    editorProps: {
      attributes: {
        class: "mint-prose",
        spellcheck: String(settings.spellcheck),
      },
    },
    onUpdate: ({ editor: ed }) => {
      const md = editorToMarkdown(ed);
      lastExternal.current = md;
      onChange?.(md);
      if (editable) {
        const { words, chars } = countWords(ed.getText());
        setCounts(words, chars);
      }
      setOutline(extractOutline(ed));
    },
    onCreate: ({ editor: ed }) => {
      // Initial `content` bypasses loadMarkdownInto — resolve image refs here
      // so figures render the moment the document opens.
      void resolveImageSrcs(
        ed.view,
        useWorkspace.getState().getActive()?.path ?? null,
      );
      if (editable) {
        const { words, chars } = countWords(ed.getText());
        setCounts(words, chars);
      }
      setOutline(extractOutline(ed));
    },
  });

  useEffect(() => {
    if (!editor) return undefined;
    // Find/navigation may walk a read-only editor too; mutating commands
    // must keep going through getLiveEditor (editable only).
    setMountedEditor(editor);
    if (editable) setLiveEditor(editor);
    return () => {
      setMountedEditor(null);
      if (editable) setLiveEditor(null);
    };
  }, [editor, editable]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(editable);
  }, [editor, editable]);

  useEffect(() => {
    if (!editor || !onScrollRatio) return;
    const dom = editor.view.dom.closest(".editor-surface") ?? editor.view.dom;
    const el = dom as HTMLElement;
    const handler = () => {
      const max = el.scrollHeight - el.clientHeight;
      onScrollRatio(max > 0 ? el.scrollTop / max : 0);
    };
    el.addEventListener("scroll", handler, { passive: true });
    return () => el.removeEventListener("scroll", handler);
  }, [editor, onScrollRatio]);

  useEffect(() => {
    if (!editor) return;
    if (content !== lastExternal.current) {
      lastExternal.current = content;
      loadMarkdownInto(editor, content);
    }
  }, [content, editor]);

  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    // Read-only preview never dims / scrolls — those are editing affordances.
    dom.classList.toggle("is-focus", editable && focusMode);
    dom.classList.toggle("is-typewriter", editable && typewriterMode);
    dom.setAttribute("spellcheck", String(settings.spellcheck));
  }, [editor, editable, focusMode, typewriterMode, settings.spellcheck]);


  return <EditorContent editor={editor} className="editor-content" />;
}
