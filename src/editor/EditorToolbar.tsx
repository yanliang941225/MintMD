import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { subscribeLiveEditor } from "./bridge";
import type { SourceEditorHandle } from "./SourceEditor";
import type { ViewMode } from "../types";
import { diagramInsertItems } from "../diagrams";

function Btn({
  onClick,
  active,
  title,
  children,
  disabled,
}: {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`tb-btn${active ? " is-active" : ""}`}
      title={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="tb-sep" />;

function DiagramMenu({
  onInsert,
  onAiGenerate,
}: {
  onInsert: (language: string, template: string) => void;
  onAiGenerate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const items = diagramInsertItems();

  return (
    <div className="menu-dropdown" ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        className={`tb-btn${open ? " is-active" : ""}`}
        title="插入专业图形 / 图表"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        图表 ▾
      </button>
      {open && (
        <div className="menu-dropdown-content diagram-menu">
          <button
            type="button"
            className="diagram-ai-item"
            onClick={() => {
              setOpen(false);
              onAiGenerate();
            }}
          >
            ✦ AI 生成图形…
          </button>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setOpen(false);
                onInsert(item.language, item.template);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface EditorToolbarProps {
  /** Active view mode — decides which command set is shown. */
  viewMode: ViewMode;
  /** Source-mode command handle (source & split). */
  source: React.RefObject<SourceEditorHandle | null>;
  onInsertImage: () => void;
  /** Open the AI sidebar with a diagram-generation prompt. */
  onAiGenerate: () => void;
}

export function EditorToolbar({
  viewMode,
  source,
  onInsertImage,
  onAiGenerate,
}: EditorToolbarProps) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [, bump] = useState(0);

  useEffect(() => {
    let intervalId = 0;
    const unsub = subscribeLiveEditor((ed) => {
      setEditor(ed);
      window.clearInterval(intervalId);
      if (ed) {
        intervalId = window.setInterval(() => bump((n) => n + 1), 300);
      }
    });
    return () => {
      window.clearInterval(intervalId);
      unsub();
    };
  }, []);

  const useSource = viewMode !== "write";

  if (!useSource && !editor) {
    return <div className="editor-toolbar" />;
  }

  /* ---------- WYSIWYG commands ---------- */
  if (!useSource && editor) {
    return (
      <div className="editor-toolbar">
        <Btn
          title="撤销"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        >
          ↺
        </Btn>
        <Btn
          title="重做"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        >
          ↻
        </Btn>
        <Sep />
        {[1, 2, 3, 4].map((lvl) => (
          <Btn
            key={lvl}
            title={`标题 ${lvl}`}
            active={editor.isActive("heading", { level: lvl })}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: lvl as 1 }).run()
            }
          >
            H{lvl}
          </Btn>
        ))}
        <Sep />
        <Btn
          title="粗体 (⌘B)"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <strong>B</strong>
        </Btn>
        <Btn
          title="斜体 (⌘I)"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <em>I</em>
        </Btn>
        <Btn
          title="删除线"
          active={editor.isActive("strike")}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <s>S</s>
        </Btn>
        <Btn
          title="下划线"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <u>U</u>
        </Btn>
        <Btn
          title="行内代码"
          active={editor.isActive("code")}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          {"</>"}
        </Btn>
        <Btn
          title="高亮"
          active={editor.isActive("mintHighlight")}
          onClick={() => editor.chain().focus().toggleMintHighlight().run()}
        >
          <mark>HL</mark>
        </Btn>
        <Sep />
        <Btn
          title="无序列表"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          •≡
        </Btn>
        <Btn
          title="有序列表"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          1.
        </Btn>
        <Btn
          title="任务列表"
          active={editor.isActive("taskList")}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          ☑
        </Btn>
        <Btn
          title="引用"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          ❝
        </Btn>
        <Btn
          title="代码块"
          active={editor.isActive("codeBlock")}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          {"{ }"}
        </Btn>
        <Sep />
        <Btn
          title="链接 (⌘K)"
          active={editor.isActive("link")}
          onClick={() => {
            const prev = editor.getAttributes("link").href as string | undefined;
            const url = window.prompt("链接地址", prev || "https://");
            if (url === null) return;
            if (url === "") {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              return;
            }
            editor
              .chain()
              .focus()
              .extendMarkRange("link")
              .setLink({ href: url })
              .run();
          }}
        >
          🔗
        </Btn>
        <Btn title="插入图片（自动保存到本地资源目录）" onClick={onInsertImage}>
          🖼
        </Btn>
        <Btn
          title="表格"
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        >
          ⊞
        </Btn>
        <Btn
          title="分割线"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          ―
        </Btn>
        <Btn
          title="行内公式"
          onClick={() => {
            const tex = window.prompt("LaTeX 行内公式", "E = mc^2");
            if (tex === null) return;
            editor
              .chain()
              .focus()
              .insertContent({ type: "mathInline", attrs: { content: tex } })
              .run();
          }}
        >
          𝑥²
        </Btn>
        <Btn
          title="公式块"
          onClick={() => {
            const tex = window.prompt("LaTeX 公式块", "\\int_0^1 x^2 dx");
            if (tex === null) return;
            editor
              .chain()
              .focus()
              .insertContent({ type: "mathBlock", attrs: { content: tex } })
              .run();
          }}
        >
          ∑
        </Btn>
        <Sep />
        <DiagramMenu
          onAiGenerate={onAiGenerate}
          onInsert={(language, template) => {
            editor
              .chain()
              .focus()
              .insertContent({
                type: "codeBlock",
                attrs: { language },
                content: [{ type: "text", text: template }],
              })
              .run();
          }}
        />
      </div>
    );
  }

  /* ---------- Source-mode commands (源码 / 分栏) ---------- */
  const run = (fn: (h: SourceEditorHandle) => void) => {
    const h = source.current;
    if (h) fn(h);
  };

  return (
    <div className="editor-toolbar">
      <Btn
        title="粗体"
        onClick={() => run((h) => h.wrap("**", "**", "粗体"))}
      >
        <strong>B</strong>
      </Btn>
      <Btn title="斜体" onClick={() => run((h) => h.wrap("*", "*", "斜体"))}>
        <em>I</em>
      </Btn>
      <Btn title="删除线" onClick={() => run((h) => h.wrap("~~", "~~", "删除"))}>
        <s>S</s>
      </Btn>
      <Btn title="行内代码" onClick={() => run((h) => h.wrap("`", "`", "code"))}>
        {"</>"}
      </Btn>
      <Btn title="高亮" onClick={() => run((h) => h.wrap("==", "==", "高亮"))}>
        <mark>HL</mark>
      </Btn>
      <Btn
        title="链接"
        onClick={() => {
          const url = window.prompt("链接地址", "https://");
          if (url === null) return;
          run((h) => h.wrap("[", `](${url})`, "链接文字"));
        }}
      >
        🔗
      </Btn>
      <Sep />
      {[1, 2, 3, 4].map((lvl) => (
        <Btn
          key={lvl}
          title={`标题 ${lvl}（再点取消）`}
          onClick={() => run((h) => h.linePrefix("#".repeat(lvl) + " "))}
        >
          H{lvl}
        </Btn>
      ))}
      <Sep />
      <Btn
        title="无序列表"
        onClick={() => run((h) => h.linePrefix("- "))}
      >
        •≡
      </Btn>
      <Btn
        title="有序列表"
        onClick={() => run((h) => h.linePrefix("1. "))}
      >
        1.
      </Btn>
      <Btn
        title="任务列表"
        onClick={() => run((h) => h.linePrefix("- [ ] "))}
      >
        ☑
      </Btn>
      <Btn
        title="引用"
        onClick={() => run((h) => h.linePrefix("> "))}
      >
        ❝
      </Btn>
      <Btn
        title="代码块"
        onClick={() => run((h) => h.insert("```\n\n```"))}
      >
        {"{ }"}
      </Btn>
      <Sep />
      <Btn title="插入图片" onClick={onInsertImage}>
        🖼
      </Btn>
      <Btn
        title="表格"
        onClick={() =>
          run((h) =>
            h.insert(
              "| 列1 | 列2 | 列3 |\n| --- | --- | --- |\n|  |  |  |",
            ),
          )
        }
      >
        ⊞
      </Btn>
      <Btn
        title="分割线"
        onClick={() => run((h) => h.insert("---"))}
      >
        ―
      </Btn>
      <Btn
        title="行内公式"
        onClick={() => run((h) => h.wrap("$", "$", "E = mc^2"))}
      >
        𝑥²
      </Btn>
      <Btn
        title="公式块"
        onClick={() => run((h) => h.insert("$$\n\n$$"))}
      >
        ∑
      </Btn>
      <Sep />
      <DiagramMenu
        onAiGenerate={onAiGenerate}
        onInsert={(language, template) => {
          run((h) => h.insert("```" + language + "\n" + template + "```"));
        }}
      />
    </div>
  );
}
