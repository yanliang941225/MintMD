import { useSettings } from "../stores/settings";
import { useWorkspace } from "../stores/workspace";
import { createSnapshot, docKeyFor } from "../lib/versions";

export interface AiEditGuard {
  /** Restore the document (and disk, when autosave is on) to before the edit. */
  undo: () => void;
}

/**
 * Snapshot the active document before an AI touches it and return a
 * one-shot undo. Undo re-saves when autosave is on so the buffer and the
 * file on disk never diverge after a reverted AI edit.
 */
export function beforeAiEdit(label = "AI 修改前"): AiEditGuard | null {
  const active = useWorkspace.getState().getActive();
  if (!active) return null;
  const { id, path, content: before } = active;
  void createSnapshot({
    docKey: docKeyFor(path, id),
    content: before,
    source: "ai",
    label,
  });
  return {
    undo: () => {
      const ws = useWorkspace.getState();
      ws.setContent(id, before);
      if (useSettings.getState().settings.autoSave) void ws.saveFile(id);
    },
  };
}
