import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { subscribeLiveEditor } from "./bridge";
import type { SourceEditorHandle } from "./SourceEditor";
import type { ViewMode } from "../types";
import { diagramInsertItems } from "../diagrams";
import { Icon, TextMark, type IconName } from "../ui/Icon";
import { TableActions, TablePicker, type TableSpec } from "./TablePicker";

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
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Icon button sized for the editor toolbar (18px glyph in 28px hit area). */
function IconBtn(props: {
  icon: IconName;
  title: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Btn
      title={props.title}
      onClick={props.onClick}
      active={props.active}
      disabled={props.disabled}
    >
      <Icon name={props.icon} size={17} />
    </Btn>
  );
}

const Sep = () => <span className="tb-sep" aria-hidden />;

/** Table insert button + grid picker popover. */
function TableMenu({ onInsert }: { onInsert: (spec: TableSpec) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="menu-dropdown" style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className={`tb-btn${open ? " is-active" : ""}`}
        title="表格 ⌘T（悬停网格选择行×列）"
        aria-label="插入表格"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="table" size={17} />
      </button>
      {open && (
        <TablePicker
          onClose={() => setOpen(false)}
          onInsert={(spec) => {
            onInsert(spec);
            setOpen(false);
          }}
        />
      )}
    </span>
  );
}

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
        aria-label="插入专业图形或图表"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="chart" size={17} />
        <span className="tb-label">图表</span>
        <Icon name="chevronDown" size={12} />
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
            <Icon name="ai" size={14} /> AI 生成图形…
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
  viewMode: ViewMode;
  source: React.RefObject<SourceEditorHandle | null>;
  onInsertImage: () => void;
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
    const inTable = editor.isActive("table");
    return (
      <div className="editor-toolbar">
        {inTable && (
          <>
            <TableActions
              can={{
                addRowBefore: editor.can().addRowBefore(),
                addRowAfter: editor.can().addRowAfter(),
                addColumnBefore: editor.can().addColumnBefore(),
                addColumnAfter: editor.can().addColumnAfter(),
                deleteRow: editor.can().deleteRow(),
                deleteColumn: editor.can().deleteColumn(),
              }}
              on={{
                addRowBefore: () => editor.chain().focus().addRowBefore().run(),
                addRowAfter: () => editor.chain().focus().addRowAfter().run(),
                addColumnBefore: () => editor.chain().focus().addColumnBefore().run(),
                addColumnAfter: () => editor.chain().focus().addColumnAfter().run(),
                deleteRow: () => editor.chain().focus().deleteRow().run(),
                deleteColumn: () => editor.chain().focus().deleteColumn().run(),
                deleteTable: () => editor.chain().focus().deleteTable().run(),
              }}
            />
            <Sep />
          </>
        )}
        <IconBtn
          icon="undo"
          title="撤销 ⌘Z"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        />
        <IconBtn
          icon="redo"
          title="重做 ⌘⇧Z"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        />
        <Sep />
        {[1, 2, 3, 4].map((lvl) => (
          <Btn
            key={lvl}
            title={`${lvl} 级标题 ⌘${lvl}`}
            active={editor.isActive("heading", { level: lvl })}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: lvl as 1 }).run()
            }
          >
            <span className="tb-heading">H{lvl}</span>
          </Btn>
        ))}
        <Sep />
        <Btn
          title="加粗 ⌘B"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <TextMark kind="bold" />
        </Btn>
        <Btn
          title="斜体 ⌘I"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <TextMark kind="italic" />
        </Btn>
        <Btn
          title="下划线 ⌘U"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <TextMark kind="underline" />
        </Btn>
        <Btn
          title="删除线 Alt+Shift+5"
          active={editor.isActive("strike")}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <TextMark kind="strike" />
        </Btn>
        <IconBtn
          icon="code"
          title="行内代码 ⌘E"
          active={editor.isActive("code")}
          onClick={() => editor.chain().focus().toggleCode().run()}
        />
        <IconBtn
          icon="highlight"
          title="高亮 ⌘⇧H"
          active={editor.isActive("mintHighlight")}
          onClick={() => editor.chain().focus().toggleMintHighlight().run()}
        />
        <Sep />
        <IconBtn
          icon="listBullet"
          title="无序列表 ⌘⇧]"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
        <IconBtn
          icon="listOrdered"
          title="有序列表 ⌘⇧["
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
        <IconBtn
          icon="listTask"
          title="任务列表 ⌘⇧X"
          active={editor.isActive("taskList")}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        />
        <IconBtn
          icon="quote"
          title="引用 ⌘⇧Q"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
        <IconBtn
          icon="codeBlock"
          title="代码块 ⌘⇧K"
          active={editor.isActive("codeBlock")}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        />
        <Sep />
        <IconBtn
          icon="link"
          title="链接 ⌘K"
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
        />
        <IconBtn
          icon="image"
          title="插入图片 ⌘⇧I（自动保存到本地资源目录）"
          onClick={onInsertImage}
        />
        <TableMenu
          onInsert={(spec) =>
            editor
              .chain()
              .focus()
              .insertTable({
                rows: spec.rows,
                cols: spec.cols,
                withHeaderRow: spec.withHeaderRow,
              })
              .run()
          }
        />
        <IconBtn
          icon="divider"
          title="分割线 ⌘⇧-"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        />
        <IconBtn
          icon="formula"
          title="行内公式 ⌘⇧M"
          onClick={() => {
            const tex = window.prompt("LaTeX 行内公式", "E = mc^2");
            if (tex === null) return;
            editor
              .chain()
              .focus()
              .insertContent({ type: "mathInline", attrs: { content: tex } })
              .run();
          }}
        />
        <IconBtn
          icon="formulaBlock"
          title="公式块 ⌘⇧B"
          onClick={() => {
            const tex = window.prompt("LaTeX 公式块", "\\int_0^1 x^2 dx");
            if (tex === null) return;
            editor
              .chain()
              .focus()
              .insertContent({ type: "mathBlock", attrs: { content: tex } })
              .run();
          }}
        />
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
      <Btn title="加粗 **文字**" onClick={() => run((h) => h.wrap("**", "**", "粗体"))}>
        <TextMark kind="bold" />
      </Btn>
      <Btn title="斜体 *文字*" onClick={() => run((h) => h.wrap("*", "*", "斜体"))}>
        <TextMark kind="italic" />
      </Btn>
      <Btn title="删除线 ~~文字~~" onClick={() => run((h) => h.wrap("~~", "~~", "删除"))}>
        <TextMark kind="strike" />
      </Btn>
      <Btn title="行内代码 `code`" onClick={() => run((h) => h.wrap("`", "`", "code"))}>
        <Icon name="code" size={17} />
      </Btn>
      <Btn title="高亮 ==文字==" onClick={() => run((h) => h.wrap("==", "==", "高亮"))}>
        <Icon name="highlight" size={17} />
      </Btn>
      <IconBtn
        icon="link"
        title="链接 [文字](url)"
        onClick={() => {
          const url = window.prompt("链接地址", "https://");
          if (url === null) return;
          run((h) => h.wrap("[", `](${url})`, "链接文字"));
        }}
      />
      <Sep />
      {[1, 2, 3, 4].map((lvl) => (
        <Btn
          key={lvl}
          title={`${lvl} 级标题（再点取消）`}
          onClick={() => run((h) => h.linePrefix("#".repeat(lvl) + " "))}
        >
          <span className="tb-heading">H{lvl}</span>
        </Btn>
      ))}
      <Sep />
      <IconBtn icon="listBullet" title="无序列表 - " onClick={() => run((h) => h.linePrefix("- "))} />
      <IconBtn
        icon="listOrdered"
        title="有序列表 1. "
        onClick={() => run((h) => h.linePrefix("1. "))}
      />
      <IconBtn
        icon="listTask"
        title="任务列表 - [ ] "
        onClick={() => run((h) => h.linePrefix("- [ ] "))}
      />
      <IconBtn icon="quote" title="引用 > " onClick={() => run((h) => h.linePrefix("> "))} />
      <IconBtn
        icon="codeBlock"
        title="代码块 ``` ```"
        onClick={() => run((h) => h.insert("```\n\n```"))}
      />
      <Sep />
      <IconBtn icon="image" title="插入图片" onClick={onInsertImage} />
      <TableMenu
        onInsert={(spec) => {
          const header = Array.from({ length: spec.cols }, (_, i) => ` 列${i + 1} `).join("|");
          const sep = Array.from({ length: spec.cols }, () => " --- ").join("|");
          const blank = Array.from({ length: spec.cols }, () => "     ").join("|");
          const lines = [
            `|${header}|`,
            `|${sep}|`,
            ...Array.from(
              { length: Math.max(0, spec.rows - (spec.withHeaderRow ? 1 : 0)) },
              () => `|${blank}|`,
            ),
          ];
          run((h) => h.insert(lines.join("\n")));
        }}
      />
      <IconBtn icon="divider" title="分割线 ---" onClick={() => run((h) => h.insert("---"))} />
      <IconBtn
        icon="formula"
        title="行内公式 $...$"
        onClick={() => run((h) => h.wrap("$", "$", "E = mc^2"))}
      />
      <IconBtn
        icon="formulaBlock"
        title="公式块 $$...$$"
        onClick={() => run((h) => h.insert("$$\n\n$$"))}
      />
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
