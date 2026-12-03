import { useEffect, useRef } from "react";
import { Editor, EditorContent, useEditor } from "@tiptap/react";
import { createExtensions } from "./extensions";
import {
  decodeMathAttrs,
  postprocessMarkdown,
  preprocessMarkdown,
} from "./markdown-io";
import { setLiveEditor } from "./bridge";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";

export function editorToMarkdown(editor: Editor): string {
  const raw = (
    editor.storage as unknown as { markdown: { getMarkdown(): string } }
  ).markdown.getMarkdown();
  return postprocessMarkdown(raw);
}

export function loadMarkdownInto(editor: Editor, md: string) {
  const prepared = preprocessMarkdown(md);
  editor.commands.setContent(prepared, false);
  // decode URI-encoded math attrs produced by preprocessMarkdown
  const json = JSON.stringify(editor.state.doc.toJSON()) as string;
  const decoded = decodeMathAttrs(json);
  if (decoded !== json) {
    editor.commands.setContent(JSON.parse(decoded), false);
  }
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
  onChange: (markdown: string) => void;
}

export function MintEditor({ content, onChange }: MintEditorProps) {
  const settings = useSettings((s) => s.settings);
  const setCounts = useUi((s) => s.setCounts);
  const setOutline = useUi((s) => s.setOutline);
  const focusMode = settings.focusMode;
  const typewriterMode = settings.typewriterMode;
  const lastExternal = useRef(content);

  const editor = useEditor({
    extensions: createExtensions(),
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
      onChange(md);
      const { words, chars } = countWords(ed.getText());
      setCounts(words, chars);
      setOutline(extractOutline(ed));
    },
    onCreate: ({ editor: ed }) => {
      const { words, chars } = countWords(ed.getText());
      setCounts(words, chars);
      setOutline(extractOutline(ed));
    },
  });

  useEffect(() => {
    if (editor) {
      setLiveEditor(editor);
      return () => setLiveEditor(null);
    }
    return undefined;
  }, [editor]);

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
    dom.classList.toggle("is-focus", focusMode);
    dom.classList.toggle("is-typewriter", typewriterMode);
    dom.setAttribute("spellcheck", String(settings.spellcheck));
  }, [editor, focusMode, typewriterMode, settings.spellcheck]);

  // Render Mermaid diagrams inside code blocks after transactions
  useEffect(() => {
    if (!editor) return;
    const renderMermaid = () => {
      const root = editor.view.dom as HTMLElement;
      root.querySelectorAll("pre").forEach((pre) => {
        const code = pre.querySelector("code");
        if (!code) return;
        const cls = `${code.className} ${pre.getAttribute("data-language") ?? ""}`;
        if (!cls.includes("language-mermaid") && !cls.includes("mermaid")) {
          return;
        }
        const src = code.textContent || "";
        let chart = pre.querySelector(".mermaid-render") as HTMLElement | null;
        if (!chart) {
          chart = document.createElement("div");
          chart.className = "mermaid-render";
          pre.appendChild(chart);
        }
        if (chart.dataset.src === src) return;
        chart.dataset.src = src;
        void (async () => {
          try {
            const mermaid = (await import("mermaid")).default;
            mermaid.initialize({
              startOnLoad: false,
              theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "neutral",
              securityLevel: "loose",
            });
            const id = `mmd-${Math.random().toString(36).slice(2, 8)}`;
            const { svg } = await mermaid.render(id, src);
            chart!.innerHTML = svg;
          } catch {
            chart!.textContent = src;
          }
        })();
      });
    };
    renderMermaid();
    editor.on("update", renderMermaid);
    return () => {
      editor.off("update", renderMermaid);
    };
  }, [editor]);

  return <EditorContent editor={editor} className="editor-content" />;
}
