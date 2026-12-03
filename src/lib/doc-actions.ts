import { isTauri } from "./tauri";
import { useWorkspace } from "../stores/workspace";

/**
 * Ensure the active document exists on disk and return its absolute path.
 * Prompts Save-As for untitled documents (never silently stores assets
 * in an undefined location). Returns null when the user cancels.
 */
export async function ensureActiveDocPath(): Promise<string | null> {
  const ws = useWorkspace.getState();
  const active = ws.getActive();
  if (!active) return null;
  if (active.path) return active.path;

  if (!isTauri()) {
    // Browser dev: synthesize a stable pseudo-path so assets resolve.
    const pseudo = `~/Documents/${active.name}`;
    return pseudo;
  }

  const { save } = await import("@tauri-apps/plugin-dialog");
  const path = await save({
    title: "先保存文档，图片才能存到本地",
    defaultPath: active.name || "untitled.md",
    filters: [{ name: "Markdown", extensions: ["md", "markdown"] }],
  });
  if (typeof path !== "string") return null;

  const ok = await useWorkspace.getState().saveFileAs(active.id, path);
  return ok ? path : null;
}
