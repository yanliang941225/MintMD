import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { useI18n } from "../i18n";
import {
  insertBlock,
  prefixLines,
  wrapSelection,
  type TextPatch,
} from "./source-commands";

export interface SourceEditorHandle {
  wrap: (before: string, after: string, placeholder?: string) => void;
  linePrefix: (prefix: string) => void;
  insert: (block: string) => void;
  focus: () => void;
  getElement: () => HTMLTextAreaElement | null;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

export interface SourceEditorProps {
  value: string;
  onChange: (v: string) => void;
  fontSize: number;
  fontFamily: string;
  /** Scroll callback (scrollTop / scrollHeight) for split-view sync. */
  onScrollRatio?: (ratio: number) => void;
}

interface Snapshot {
  value: string;
  start: number;
  end: number;
}

const HISTORY_LIMIT = 100;

function applyPatch(
  el: HTMLTextAreaElement,
  patch: TextPatch,
  onChange: (v: string) => void,
): void {
  onChange(patch.value);
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(patch.selectionStart, patch.selectionEnd);
  });
}

export const SourceEditor = forwardRef<SourceEditorHandle, SourceEditorProps>(
  function SourceEditor({ value, onChange, fontSize, fontFamily, onScrollRatio }, ref) {
    const { t } = useI18n();
    const elRef = useRef<HTMLTextAreaElement>(null);
    const history = useRef<Snapshot[]>([]);
    const future = useRef<Snapshot[]>([]);
    const lastPushed = useRef<string>("");
    const coalesceTimer = useRef(0);
    const bump = useRef(0);

    const snapshot = (): Snapshot => {
      const el = elRef.current;
      return {
        value: el ? el.value : value,
        start: el ? el.selectionStart : 0,
        end: el ? el.selectionEnd : 0,
      };
    };

    /** Record a history step, coalescing bursts of typing into one step. */
    const record = (force = false) => {
      const snap = snapshot();
      if (!force && snap.value === lastPushed.current) return;
      window.clearTimeout(coalesceTimer.current);
      const push = () => {
        if (snap.value === lastPushed.current) return;
        history.current.push(snap);
        if (history.current.length > HISTORY_LIMIT) history.current.shift();
        future.current = [];
        lastPushed.current = snap.value;
        bump.current++;
      };
      if (force) push();
      else {
        // small coalesce window so one word = one undo step
        coalesceTimer.current = window.setTimeout(push, 400);
      }
    };

    // seed history on mount / external value replacement
    useEffect(() => {
      if (lastPushed.current === "" && value) {
        history.current = [{ value, start: value.length, end: value.length }];
        lastPushed.current = value;
      }
    }, [value]);

    // when the external value jumps (file switch / agent write), snapshot it
    useEffect(() => {
      const el = elRef.current;
      if (el && value !== el.value) {
        history.current.push({ value, start: value.length, end: value.length });
        future.current = [];
        lastPushed.current = value;
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    const restore = (snap: Snapshot) => {
      const el = elRef.current;
      onChange(snap.value);
      lastPushed.current = snap.value;
      requestAnimationFrame(() => {
        if (!el) return;
        el.focus();
        el.setSelectionRange(snap.start, snap.end);
      });
    };

    useImperativeHandle(ref, () => ({
      wrap(before, after, placeholder) {
        const el = elRef.current;
        if (!el) return;
        record(true);
        applyPatch(
          el,
          wrapSelection(
            { value: el.value, start: el.selectionStart, end: el.selectionEnd },
            before,
            after,
            placeholder,
          ),
          onChange,
        );
        lastPushed.current = "";
        record(true);
      },
      linePrefix(prefix) {
        const el = elRef.current;
        if (!el) return;
        record(true);
        applyPatch(
          el,
          prefixLines(
            { value: el.value, start: el.selectionStart, end: el.selectionEnd },
            prefix,
          ),
          onChange,
        );
        lastPushed.current = "";
        record(true);
      },
      insert(block) {
        const el = elRef.current;
        if (!el) return;
        record(true);
        applyPatch(
          el,
          insertBlock(
            { value: el.value, start: el.selectionStart, end: el.selectionEnd },
            block,
          ),
          onChange,
        );
        lastPushed.current = "";
        record(true);
      },
      focus() {
        elRef.current?.focus();
      },
      getElement: () => elRef.current,
      undo: () => {
        window.clearTimeout(coalesceTimer.current);
        if (history.current.length <= 1) return;
        const current = history.current.pop();
        if (current) future.current.push(current);
        const prev = history.current[history.current.length - 1];
        if (prev) restore(prev);
        bump.current++;
      },
      redo: () => {
        const next = future.current.pop();
        if (!next) return;
        history.current.push(next);
        restore(next);
        bump.current++;
      },
      canUndo: () => history.current.length > 1,
      canRedo: () => future.current.length > 0,
    }));

    return (
      <textarea
        ref={elRef}
        className="source-editor"
        value={value}
        spellCheck={false}
        onChange={(e) => {
          onChange(e.target.value);
          record(false);
        }}
        onScroll={(e) => {
          const t = e.currentTarget;
          const max = t.scrollHeight - t.clientHeight;
          onScrollRatio?.(max > 0 ? t.scrollTop / max : 0);
        }}
        onKeyDown={(e) => {
          const mod = e.metaKey || e.ctrlKey;
          if (!mod) return;
          if (e.key.toLowerCase() === "z" && !e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            window.clearTimeout(coalesceTimer.current);
            if (history.current.length > 1) {
              const current = history.current.pop();
              if (current) future.current.push(current);
              const prev = history.current[history.current.length - 1];
              if (prev) restore(prev);
              bump.current++;
            }
          } else if (
            (e.key.toLowerCase() === "z" && e.shiftKey) ||
            e.key.toLowerCase() === "y"
          ) {
            e.preventDefault();
            e.stopPropagation();
            const next = future.current.pop();
            if (next) {
              history.current.push(next);
              restore(next);
              bump.current++;
            }
          }
        }}
        style={{ fontSize, fontFamily }}
        placeholder={`# ${t("placeholder.source")}`}
      />
    );
  },
);
