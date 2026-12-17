import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/core";

export interface FindMatch {
  from: number;
  to: number;
}

interface FindState {
  matches: FindMatch[];
  /** Index into matches of the active one, or -1. */
  current: number;
}

export const findHighlightKey = new PluginKey<FindState>("mintFindHighlight");

/**
 * Highlights find matches with ProseMirror decorations instead of relying
 * on the DOM selection — a read-only editor (阅读模式) cannot take focus,
 * so a selection-only find would move invisibly. Decorations render in
 * both modes and survive focus staying in the find input.
 */
export const FindHighlight = Extension.create({
  name: "findHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findHighlightKey,
        state: {
          init: () => ({ matches: [], current: -1 }),
          apply(tr, prev) {
            const meta = tr.getMeta(findHighlightKey) as FindState | undefined;
            if (meta) return meta;
            if (!prev.matches.length) return prev;
            // Keep highlights glued to their text while the doc changes.
            const matches = prev.matches
              .map((m) => ({
                from: tr.mapping.map(m.from),
                to: tr.mapping.map(m.to),
              }))
              .filter((m) => m.to > m.from);
            return { matches, current: prev.current };
          },
        },
        props: {
          decorations(state) {
            const s = findHighlightKey.getState(state);
            if (!s || !s.matches.length) return null;
            return DecorationSet.create(
              state.doc,
              s.matches.map((m, i) =>
                Decoration.inline(m.from, m.to, {
                  class: i === s.current ? "find-current" : "find-match",
                }),
              ),
            );
          },
        },
      }),
    ];
  },
});

/** Paint the current match set (meta-only transaction — no doc change). */
export function setFindHighlights(
  ed: Editor,
  matches: FindMatch[],
  current: number,
): void {
  ed.view.dispatch(
    ed.state.tr.setMeta(findHighlightKey, { matches, current }),
  );
}

export function clearFindHighlights(ed: Editor | null): void {
  if (!ed) return;
  const s = findHighlightKey.getState(ed.state);
  if (!s || !s.matches.length) return;
  ed.view.dispatch(
    ed.state.tr.setMeta(findHighlightKey, { matches: [], current: -1 }),
  );
}
