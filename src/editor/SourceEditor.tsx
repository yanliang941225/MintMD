import { forwardRef, useImperativeHandle, useRef } from "react";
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
}

export interface SourceEditorProps {
  value: string;
  onChange: (v: string) => void;
  fontSize: number;
  fontFamily: string;
  /** Scroll callback (scrollTop / scrollHeight) for split-view sync. */
  onScrollRatio?: (ratio: number) => void;
}

function applyPatch(
  el: HTMLTextAreaElement,
  patch: TextPatch,
  onChange: (v: string) => void,
): void {
  onChange(patch.value);
  // Restore caret after React re-renders the controlled textarea.
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(patch.selectionStart, patch.selectionEnd);
  });
}

export const SourceEditor = forwardRef<SourceEditorHandle, SourceEditorProps>(
  function SourceEditor({ value, onChange, fontSize, fontFamily, onScrollRatio }, ref) {
    const elRef = useRef<HTMLTextAreaElement>(null);

    useImperativeHandle(ref, () => ({
      wrap(before, after, placeholder) {
        const el = elRef.current;
        if (!el) return;
        applyPatch(
          el,
          wrapSelection(
            {
              value: el.value,
              start: el.selectionStart,
              end: el.selectionEnd,
            },
            before,
            after,
            placeholder,
          ),
          onChange,
        );
      },
      linePrefix(prefix) {
        const el = elRef.current;
        if (!el) return;
        applyPatch(
          el,
          prefixLines(
            {
              value: el.value,
              start: el.selectionStart,
              end: el.selectionEnd,
            },
            prefix,
          ),
          onChange,
        );
      },
      insert(block) {
        const el = elRef.current;
        if (!el) return;
        applyPatch(
          el,
          insertBlock(
            {
              value: el.value,
              start: el.selectionStart,
              end: el.selectionEnd,
            },
            block,
          ),
          onChange,
        );
      },
      focus() {
        elRef.current?.focus();
      },
      getElement: () => elRef.current,
    }));

    return (
      <textarea
        ref={elRef}
        className="source-editor"
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          const t = e.currentTarget;
          const max = t.scrollHeight - t.clientHeight;
          onScrollRatio?.(max > 0 ? t.scrollTop / max : 0);
        }}
        style={{ fontSize, fontFamily }}
        placeholder="# 从 Markdown 源码开始…"
      />
    );
  },
);
