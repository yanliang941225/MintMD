import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { subscribeLiveEditor, getLiveEditor } from "./bridge";
import type { SourceEditorHandle } from "./SourceEditor";
import type { ViewMode } from "../types";
import { diagramInsertItems, installBuiltinDiagrams } from "../diagrams";
import { actionDisplay } from "../app/keymap";
import { useI18n } from "../i18n";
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

/** Icon button sized for the editor toolbar (17px glyph in 30px hit area).
 *  `label` renders a short text beside the icon so the action is obvious. */
function IconBtn(props: {
  icon: IconName;
  title: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  label?: string;
  /** Shown in the "⋯" overflow menu when the row is too narrow. */
  secondary?: boolean;
}) {
  return (
    <span className={props.secondary ? "tb-secondary" : undefined}>
      <Btn
        title={props.title}
        onClick={props.onClick}
        active={props.active}
        disabled={props.disabled}
      >
        <Icon name={props.icon} size={17} />
        {props.label ? <span className="tb-label">{props.label}</span> : null}
      </Btn>
    </span>
  );
}

const Sep = () => <span className="tb-sep" aria-hidden />;

/** "⋯" overflow menu — holds the secondary tools when space is tight. */
function OverflowMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <span className={`menu-dropdown tb-overflow${open ? " is-open" : ""}`} ref={ref}>
      <button
        type="button"
        className={`tb-btn${open ? " is-active" : ""}`}
        title={t("edit.moreTools")}
        aria-label={t("edit.moreTools")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="more" size={17} />
      </button>
      {open && (
        <div className="menu-dropdown-content tb-overflow-menu">
          {children}
        </div>
      )}
    </span>
  );
}

/** Image insert: pick a file, or capture a screenshot (region / fullscreen). */
function ImageMenu({ onInsert }: { onInsert: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const capture = (mode: "region" | "fullscreen") => {
    setOpen(false);
    void (async () => {
      try {
        const { captureAndStoreImage } = await import("../lib/image-store");
        const stored = await captureAndStoreImage(mode);
        if (!stored) return;
        const ed = getLiveEditor();
        if (ed) {
          ed.chain()
            .focus()
            .insertContent({
              type: "image",
              attrs: {
                src: stored.displayUrl,
                ref: stored.ref,
                alt: "screenshot",
              },
            })
            .run();
        }
        const { useUi } = await import("../stores/ui");
        useUi
          .getState()
          .showToast(t("toast.imageSaved", { ref: stored.ref }));
      } catch (e) {
        const { useUi } = await import("../stores/ui");
        useUi.getState().showToast(String(e));
      }
    })();
  };

  return (
    <span className={`menu-dropdown${open ? " is-open" : ""}`} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className={`tb-btn${open ? " is-active" : ""}`}
        title={t("edit.image", { shortcut: "⌘⇧I" })}
        aria-label={t("insert.image")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="image" size={17} />
        <span className="tb-label">{t("edit.imageShort")}</span>
      </button>
      {open && (
        <div className="menu-dropdown-content image-menu">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onInsert();
            }}
          >
            <Icon name="fileOpen" size={13} /> {t("insert.pickFile")}
          </button>
          <button type="button" onClick={() => capture("region")}>
            <Icon name="crop" size={13} /> {t("insert.shotRegion")}
          </button>
          <button type="button" onClick={() => capture("fullscreen")}>
            <Icon name="target" size={13} /> {t("insert.shotFull")}
          </button>
        </div>
      )}
    </span>
  );
}

/** Table insert button + grid picker popover. */
function TableMenu({ onInsert }: { onInsert: (spec: TableSpec) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <span className={`menu-dropdown${open ? " is-open" : ""}`} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className={`tb-btn${open ? " is-active" : ""}`}
        title={t("edit.table", { shortcut: "⌘T" })}
        aria-label={t("table.insert")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="table" size={17} />
        <span className="tb-label">{t("edit.tableShort")}</span>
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
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  installBuiltinDiagrams();
  const items = diagramInsertItems();

  return (
    <div className={`menu-dropdown${open ? " is-open" : ""}`} ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        className={`tb-btn${open ? " is-active" : ""}`}
        title={t("edit.diagrams")}
        aria-label={t("edit.diagrams")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="chart" size={17} />
        <span className="tb-label">{t("diagram.title")}</span>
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
            <Icon name="ai" size={14} /> {t("diagram.aiGenerate")}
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
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  // Decide compact vs full ONCE per layout change by measuring the
  // natural (all-visible) width — measuring the visible row would
  // oscillate (hide labels → fits → show labels → overflow → …).
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const check = () => {
      const clone = el.cloneNode(true) as HTMLElement;
      clone.style.cssText =
        "position:absolute;visibility:hidden;pointer-events:none;flex-wrap:nowrap;width:max-content;";
      clone.querySelectorAll<HTMLElement>(".tb-label").forEach((n) => {
        n.style.display = "inline";
      });
      clone
        .querySelectorAll<HTMLElement>(".tb-secondary, .tb-overflow-wrap")
        .forEach((n) => {
          n.style.display = "inline-flex";
        });
      el.parentElement?.appendChild(clone);
      const fullWidth = clone.scrollWidth;
      clone.remove();
      const needCompact = fullWidth > el.clientWidth + 2;
      setCompact((prev) => (prev === needCompact ? prev : needCompact));
    };
    const raf = requestAnimationFrame(check);
    const timer = window.setTimeout(check, 120);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  });
  const { t } = useI18n();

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
      <div ref={toolbarRef} className={`editor-toolbar${compact ? " is-compact" : ""}`}>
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
          title={t("edit.undo", { shortcut: "⌘Z" })}
          label={t("act.editUndo")}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        />
        <IconBtn
          icon="redo"
          title={t("edit.redo", { shortcut: "⌘⇧Z" })}
          label={t("act.editRedo")}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        />
        <Sep />
        {[1, 2, 3].map((lvl) => (
          <Btn
            key={lvl}
            title={t("edit.heading", {
              level: lvl,
              shortcut: actionDisplay(`block.h${lvl}`),
            })}
            active={editor.isActive("heading", { level: lvl })}
            onClick={() =>
              editor.chain().focus().toggleHeading({ level: lvl as 1 }).run()
            }
          >
            <span className="tb-heading">H{lvl}</span>
          </Btn>
        ))}
        <Btn
          title={t("edit.paragraph", {
            shortcut: actionDisplay("block.paragraph"),
          })}
          active={false}
          onClick={() => editor.chain().focus().setParagraph().run()}
        >
          <span className="tb-heading">¶</span>
        </Btn>
        <span className="tb-secondary">
          <Btn
            title={t("edit.heading", { level: 4, shortcut: actionDisplay("block.h4") })}
            active={editor.isActive("heading", { level: 4 })}
            onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
          >
            <span className="tb-heading">H4</span>
          </Btn>
        </span>
        <Sep />
        <Btn
          title={t("edit.bold", { shortcut: "⌘B" })}
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <TextMark kind="bold" />
        </Btn>
        <Btn
          title={t("edit.italic", { shortcut: "⌘I" })}
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <TextMark kind="italic" />
        </Btn>
        <Btn
          title={t("edit.underline", { shortcut: "⌘U" })}
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <TextMark kind="underline" />
        </Btn>
        <span className="tb-secondary">
          <Btn
            title={t("edit.strike", { shortcut: "Alt+Shift+5" })}
            active={editor.isActive("strike")}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <TextMark kind="strike" />
          </Btn>
        </span>
        <span className="tb-secondary">
        <IconBtn
          icon="code"
          title={t("edit.code", { shortcut: "⌘E" })}
          label={t("edit.codeShort")}
          active={editor.isActive("code")}
          onClick={() => editor.chain().focus().toggleCode().run()}
        />
      </span>
        <span className="tb-secondary">
        <IconBtn
          icon="highlight"
          title={t("edit.highlight", { shortcut: "⌘⇧H" })}
          label={t("edit.highlightShort")}
          active={editor.isActive("mintHighlight")}
          onClick={() => editor.chain().focus().toggleMintHighlight().run()}
        />
      </span>
        <Sep />
        <IconBtn
          icon="listBullet"
          title={t("edit.listBullet", { shortcut: "⌘⇧]" })}
          label={t("edit.listBulletShort")}
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
        <IconBtn
          icon="listOrdered"
          title={t("edit.listOrdered", { shortcut: "⌘⇧[" })}
          label={t("edit.listOrderedShort")}
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
        <IconBtn
          icon="listTask"
          title={t("edit.listTask", { shortcut: "⌘⇧X" })}
          label={t("edit.listTaskShort")}
          active={editor.isActive("taskList")}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        />
        <span className="tb-secondary">
        <IconBtn
          icon="quote"
          title={t("edit.quote", { shortcut: "⌘⇧Q" })}
          label={t("edit.quoteShort")}
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
      </span>
        <span className="tb-secondary">
        <IconBtn
          icon="codeBlock"
          title={t("edit.codeBlock", { shortcut: "⌘⇧K" })}
          label={t("edit.codeBlockShort")}
          active={editor.isActive("codeBlock")}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        />
      </span>
        <Sep />
        <IconBtn
          icon="link"
          title={t("edit.link", { shortcut: "⌘K" })}
          label={t("edit.linkShort")}
          active={editor.isActive("link")}
          onClick={() => {
            const prev = editor.getAttributes("link").href as string | undefined;
            const url = window.prompt(t("prompt.linkUrl"), prev || "https://");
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
        <ImageMenu onInsert={onInsertImage} />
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
        <span className="tb-secondary">
        <IconBtn
          icon="divider"
          title={t("edit.divider", { shortcut: "⌘⇧-" })}
          label={t("edit.dividerShort")}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        />
      </span>
        <span className="tb-secondary">
        <IconBtn
          icon="formula"
          title={t("edit.formulaInline", { shortcut: "⌘⇧M" })}
          label={t("edit.formulaInlineShort")}
          onClick={() => {
            const tex = window.prompt(t("prompt.formulaInline"), "E = mc^2");
            if (tex === null) return;
            editor
              .chain()
              .focus()
              .insertContent({ type: "mathInline", attrs: { content: tex } })
              .run();
          }}
        />
      </span>
        <span className="tb-secondary">
        <IconBtn
          icon="formulaBlock"
          title={t("edit.formulaBlock", { shortcut: "⌘⇧B" })}
          label={t("edit.formulaBlockShort")}
          onClick={() => {
            const tex = window.prompt(t("prompt.formulaBlock"), "\\int_0^1 x^2 dx");
            if (tex === null) return;
            editor
              .chain()
              .focus()
              .insertContent({ type: "mathBlock", attrs: { content: tex } })
              .run();
          }}
        />
      </span>
        <Sep />
        <DiagramMenu
          onAiGenerate={onAiGenerate}
          onInsert={(language, template) => {
            // Leave the caret in a fresh paragraph after the block — the
            // diagram node view has no contentDOM, so a caret parked inside
            // it can never be repositioned by clicking.
            editor
              .chain()
              .focus()
              .insertContent([
                {
                  type: "codeBlock",
                  attrs: { language },
                  content: [{ type: "text", text: template }],
                },
                { type: "paragraph" },
              ])
              .run();
          }}
        />
        <span className="tb-overflow-wrap">
          <OverflowMenu>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
            >
              H4
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              {t("edit.strikeShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              {t("edit.codeShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().toggleMintHighlight().run()}
            >
              {t("edit.highlightShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              {t("edit.quoteShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              {t("edit.codeBlockShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
            >
              {t("edit.dividerShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => {
                const tex = window.prompt("LaTeX 行内公式", "E = mc^2");
                if (tex !== null) {
                  editor
                    .chain()
                    .focus()
                    .insertContent({ type: "mathInline", attrs: { content: tex } })
                    .run();
                }
              }}
            >
              {t("edit.formulaInlineShort")}
            </button>
            <button
              type="button"
              className="tb-overflow-item"
              onClick={() => {
                const tex = window.prompt("LaTeX 公式块", "\\int_0^1 x^2 dx");
                if (tex !== null) {
                  editor
                    .chain()
                    .focus()
                    .insertContent({ type: "mathBlock", attrs: { content: tex } })
                    .run();
                }
              }}
            >
              {t("edit.formulaBlockShort")}
            </button>
          </OverflowMenu>
        </span>
      </div>
    );
  }

  /* ---------- Source-mode commands (源码 / 分栏) ---------- */
  const run = (fn: (h: SourceEditorHandle) => void) => {
    const h = source.current;
    if (h) fn(h);
  };

  return (
    <div ref={toolbarRef} className={`editor-toolbar${compact ? " is-compact" : ""}`}>
      <Btn title={t("edit.boldHint")} onClick={() => run((h) => h.wrap("**", "**", "text"))}>
        <TextMark kind="bold" />
      </Btn>
      <Btn title={t("edit.italicHint")} onClick={() => run((h) => h.wrap("*", "*", "text"))}>
        <TextMark kind="italic" />
      </Btn>
      <Btn title={t("edit.strikeHint")} onClick={() => run((h) => h.wrap("~~", "~~", "text"))}>
        <TextMark kind="strike" />
      </Btn>
      <Btn title={t("edit.codeHint")} onClick={() => run((h) => h.wrap("`", "`", "code"))}>
        <Icon name="code" size={17} />
      </Btn>
      <Btn title={t("edit.highlightHint")} onClick={() => run((h) => h.wrap("==", "==", "text"))}>
        <Icon name="highlight" size={17} />
      </Btn>
      <IconBtn
        icon="link"
        title={t("edit.linkHint")}
        onClick={() => {
          const url = window.prompt(t("prompt.linkUrl"), "https://");
          if (url === null) return;
          run((h) => h.wrap("[", `](${url})`, "text"));
        }}
      />
      <Sep />
      {[1, 2, 3, 4].map((lvl) => (
        <Btn
          key={lvl}
          title={t("edit.headingToggle", { level: lvl })}
          onClick={() => run((h) => h.linePrefix("#".repeat(lvl) + " "))}
        >
          <span className="tb-heading">H{lvl}</span>
        </Btn>
      ))}
      <Sep />
      <IconBtn icon="listBullet" title={t("edit.listBulletHint")} onClick={() => run((h) => h.linePrefix("- "))} />
      <IconBtn
        icon="listOrdered"
        title={t("edit.listOrderedHint")}
        onClick={() => run((h) => h.linePrefix("1. "))}
      />
      <IconBtn
        icon="listTask"
        title={t("edit.listTaskHint")}
        onClick={() => run((h) => h.linePrefix("- [ ] "))}
      />
      <IconBtn icon="quote" title={t("edit.quoteHint")} onClick={() => run((h) => h.linePrefix("> "))} />
      <IconBtn
        icon="codeBlock"
        title={t("edit.codeBlockHint")}
        onClick={() => run((h) => h.insert("```\n\n```"))}
      />
      <Sep />
      <ImageMenu onInsert={onInsertImage} />
      <TableMenu
        onInsert={(spec) => {
          const header = Array.from({ length: spec.cols }, (_, i) => ` Col${i + 1} `).join("|");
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
      <IconBtn icon="divider" title={t("edit.dividerHint")} onClick={() => run((h) => h.insert("---"))} />
      <IconBtn
        icon="formula"
        title={t("edit.formulaInlineHint")}
        onClick={() => run((h) => h.wrap("$", "$", "E = mc^2"))}
      />
      <IconBtn
        icon="formulaBlock"
        title={t("edit.formulaBlockHint")}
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
