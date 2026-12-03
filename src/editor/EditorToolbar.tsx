import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { subscribeLiveEditor } from "./bridge";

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

export function EditorToolbar() {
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

  if (!editor) return <div className="editor-toolbar" />;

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
      <span className="tb-sep" />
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
      <span className="tb-sep" />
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
      <span className="tb-sep" />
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
      <span className="tb-sep" />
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
      <Btn
        title="插入图片（本地文件自动保存到文档资源目录）"
        onClick={() => {
          void (async () => {
            const { pickAndStoreImage } = await import("../lib/image-store");
            const stored = await pickAndStoreImage();
            if (stored) {
              editor
                .chain()
                .focus()
                .insertContent({
                  type: "image",
                  attrs: { src: stored.displayUrl, ref: stored.ref, alt: "image" },
                })
                .run();
              return;
            }
            // Fallback: remote URL
            const url = window.prompt("或输入图片地址");
            if (url) editor.chain().focus().setImage({ src: url }).run();
          })();
        }}
      >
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
    </div>
  );
}
