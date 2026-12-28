import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { useI18n } from "../i18n";
import { useUi } from "../stores/ui";
import { getLiveEditor, getMountedEditor, setProgrammaticSelection } from "../editor/bridge";
import {
  clearFindHighlights,
  setFindHighlights,
} from "../editor/find-highlight";
import { editorToMarkdown } from "../editor/MintEditor";
import { preprocessMarkdown } from "../editor/markdown-io";
import { Icon } from "../ui/Icon";
import type { SourceEditorHandle } from "../editor/SourceEditor";

interface FindReplaceProps {
  /** Source-mode textarea handle (源码/分栏). */
  getSource?: () => SourceEditorHandle | null;
  /** True when the editable surface is the source textarea. */
  isSourceMode?: () => boolean;
  /** Changes when the editing surface switches (write/read/source/split). */
  surface?: string;
}

interface Match {
  from: number;
  to: number;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** All case-insensitive matches in a plain string. */
function matchesInText(text: string, query: string): Match[] {
  if (!query) return [];
  const re = new RegExp(escapeRe(query), "gi");
  const out: Match[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push({ from: m.index, to: m.index + m[0].length });
    if (m[0].length === 0) re.lastIndex++;
  }
  return out;
}

/** Matches inside a TipTap doc (text nodes; cross-mark matches skipped). */
function matchesInDoc(ed: Editor, query: string): Match[] {
  if (!query) return [];
  const out: Match[] = [];
  ed.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return true;
    for (const m of matchesInText(node.text, query)) {
      out.push({ from: pos + m.from, to: pos + m.to });
    }
    return true;
  });
  return out;
}

export function FindReplace({ getSource, isSourceMode, surface }: FindReplaceProps) {
  const { t } = useI18n();
  const open = useUi((s) => s.findOpen);
  const setOpen = useUi((s) => s.setFindOpen);
  const query = useUi((s) => s.findQuery);
  const setQuery = useUi((s) => s.setFindQuery);
  const replace = useUi((s) => s.replaceQuery);
  const setReplace = useUi((s) => s.setReplaceQuery);
  const findMode = useUi((s) => s.findMode);
  const setFindMode = useUi((s) => s.setFindMode);
  const showToast = useUi((s) => s.showToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const [hits, setHits] = useState(0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Escape closes the bar from anywhere — after 下一个 the focus sits in
  // the editor, whose keydown never bubbles through the bar's own handler.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      getMountedEditor()?.commands.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, setOpen]);

  const sourceEl = (): HTMLTextAreaElement | null =>
    isSourceMode?.() ? (getSource?.()?.getElement() ?? null) : null;

  /** Jump to the next/previous match relative to the current selection. */
  const navigate = useCallback(
    (dir: 1 | -1) => {
      if (!query) return;
      const el = sourceEl();
      if (el) {
        const matches = matchesInText(el.value, query);
        if (!matches.length) {
          setHits(0);
          setCurrent(0);
          return;
        }
        const caret = dir === 1 ? el.selectionEnd : el.selectionStart;
        let idx: number;
        if (dir === 1) {
          idx = matches.findIndex((m) => m.from >= caret);
          if (idx === -1) idx = 0; // wrap to the first
        } else {
          idx = -1;
          for (let i = matches.length - 1; i >= 0; i--) {
            if (matches[i].to <= caret) {
              idx = i;
              break;
            }
          }
          if (idx === -1) idx = matches.length - 1; // wrap to the last
        }
        const m = matches[idx];
        el.focus();
        el.setSelectionRange(m.from, m.to);
        setHits(matches.length);
        setCurrent(idx + 1);
        return;
      }
      const ed = getMountedEditor();
      if (!ed) return;
      const matches = matchesInDoc(ed, query);
      if (!matches.length) {
        clearFindHighlights(ed);
        setHits(0);
        setCurrent(0);
        return;
      }
      const sel = ed.state.selection;
      const caret = dir === 1 ? sel.to : sel.from;
      let idx: number;
      if (dir === 1) {
        idx = matches.findIndex((m) => m.from >= caret);
        if (idx === -1) idx = 0;
      } else {
        idx = -1;
        for (let i = matches.length - 1; i >= 0; i--) {
          if (matches[i].to <= caret) {
            idx = i;
            break;
          }
        }
        if (idx === -1) idx = matches.length - 1;
      }
      const m = matches[idx];
      setFindHighlights(ed, matches, idx);
      // Mark the jump as programmatic so the AI selection toolbar does
      // not pop up on every find step. The flag is consumed by the
      // selectionchange handler; the timeout is a fallback in case the
      // selection did not actually change.
      setProgrammaticSelection(true);
      ed.chain()
        .focus()
        .setTextSelection({ from: m.from, to: m.to })
        .scrollIntoView()
        .run();
      window.setTimeout(() => setProgrammaticSelection(false), 200);
      setHits(matches.length);
      setCurrent(idx + 1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, surface],
  );

  // Count matches for the current query/surface and paint highlights.
  useEffect(() => {
    if (!open || !query) {
      setHits(0);
      setCurrent(0);
      clearFindHighlights(getMountedEditor());
      return;
    }
    const el = sourceEl();
    if (el) {
      setHits(matchesInText(el.value, query).length);
      setCurrent(0);
      return;
    }
    const ed = getMountedEditor();
    if (ed) {
      const matches = matchesInDoc(ed, query);
      setHits(matches.length);
      setFindHighlights(ed, matches, -1);
    } else {
      setHits(0);
    }
    setCurrent(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open, surface]);

  // Jump to the first match as the query changes (standard find-bar feel).
  useEffect(() => {
    if (open && query) navigate(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  if (!open) return null;

  const canReplace = sourceEl() ? true : !!getLiveEditor();

  const doReplaceAll = () => {
    if (!query) return;
    const el = sourceEl();
    if (el) {
      const re = new RegExp(escapeRe(query), "gi");
      el.value = el.value.replace(re, replace);
      // React-controlled textarea: an input event syncs onChange + undo.
      el.dispatchEvent(new Event("input", { bubbles: true }));
      setHits(matchesInText(el.value, query).length);
      setCurrent(0);
      showToast(t("toast.replaced"));
      return;
    }
    const ed = getLiveEditor();
    if (!ed) return;
    const re = new RegExp(escapeRe(query), "gi");
    // Replace in markdown source for fidelity
    const md = editorToMarkdown(ed).replace(re, replace);
    ed.commands.setContent(preprocessMarkdown(md), true);
    setHits(matchesInDoc(ed, query).length);
    setCurrent(0);
    showToast(t("toast.replaced"));
  };

  return (
    <div className="find-bar">
      <input
        ref={inputRef}
        className="find-input"
        placeholder={t("find.find")}
        value={query}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            navigate(e.shiftKey ? -1 : 1);
          }
        }}
      />
      <span className="find-count">
        {query
          ? current > 0
            ? `${current}/${hits}`
            : t("find.matches", { count: hits })
          : ""}
      </span>
      <button
        type="button"
        className="icon-btn"
        title={t("find.prev")}
        aria-label={t("find.prev")}
        disabled={!hits}
        onClick={() => navigate(-1)}
      >
        <Icon name="chevronUp" size={14} />
      </button>
      <button
        type="button"
        className="icon-btn"
        title={t("find.next")}
        aria-label={t("find.next")}
        disabled={!hits}
        onClick={() => navigate(1)}
      >
        <Icon name="chevronDown" size={14} />
      </button>
      <button
        type="button"
        className="icon-btn"
        title={t("find.toggleReplace")}
        aria-label={t("find.toggleReplace")}
        aria-expanded={findMode === "replace"}
        onClick={() =>
          setFindMode(findMode === "replace" ? "find" : "replace")
        }
      >
        <Icon
          name={findMode === "replace" ? "chevronDown" : "chevronRight"}
          size={14}
        />
      </button>
      {findMode === "replace" && (
        <>
          <input
            className="find-input"
            placeholder={t("find.replace")}
            value={replace}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setReplace(e.target.value)}
          />
          <button
            type="button"
            className="ghost-btn"
            disabled={!query || !canReplace}
            onClick={doReplaceAll}
          >
            {t("find.replaceAll")}
          </button>
        </>
      )}
      <button
        type="button"
        className="icon-btn"
        title={t("find.close")}
        aria-label={t("common.close")}
        onClick={() => setOpen(false)}
      >
        <Icon name="close" size={15} />
      </button>
    </div>
  );
}
