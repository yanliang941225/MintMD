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

/**
 * The mounted editor even when read-only (阅读模式). Find/navigation can
 * walk it; mutating commands must keep using getLiveEditor.
 */
let mountedEditor: Editor | null = null;

export function setMountedEditor(ed: Editor | null) {
  mountedEditor = ed;
}

export function getMountedEditor(): Editor | null {
  return mountedEditor;
}

export function subscribeLiveEditor(fn: (ed: Editor | null) => void): () => void {
  listeners.add(fn);
  fn(liveEditor);
  return () => {
    listeners.delete(fn);
  };
}
