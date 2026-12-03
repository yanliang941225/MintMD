import type { Editor } from "@tiptap/core";

/** Module-level bridge so toolbars / AI panels can reach the live editor. */
let liveEditor: Editor | null = null;
const listeners = new Set<(ed: Editor | null) => void>();

export function setLiveEditor(ed: Editor | null) {
  liveEditor = ed;
  listeners.forEach((fn) => fn(ed));
}

export function getLiveEditor(): Editor | null {
  return liveEditor;
}

export function subscribeLiveEditor(fn: (ed: Editor | null) => void): () => void {
  listeners.add(fn);
  fn(liveEditor);
  return () => {
    listeners.delete(fn);
  };
}
