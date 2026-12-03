import { invoke } from "@tauri-apps/api/core";

export async function ping(): Promise<string> {
  try {
    return await invoke<string>("ping");
  } catch {
    return "browser";
  }
}

export async function readTextFile(path: string): Promise<string> {
  return invoke<string>("read_text_file", { path });
}

export async function writeTextFile(
  path: string,
  contents: string,
): Promise<void> {
  await invoke("write_text_file", { path, contents });
}

/** Write binary data (e.g. pasted image bytes) to a file, creating parents. */
export async function writeBinaryFile(
  path: string,
  contents: Uint8Array,
): Promise<void> {
  await invoke("write_binary_file", {
    path,
    contents: Array.from(contents),
  });
}

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
}

export async function listDirectory(path: string): Promise<FileEntry[]> {
  return invoke<FileEntry[]>("list_directory", { path });
}

export async function createDirectory(path: string): Promise<void> {
  await invoke("create_directory", { path });
}

export async function pathExists(path: string): Promise<boolean> {
  return invoke<boolean>("path_exists", { path });
}

/** True when running inside the Tauri webview (Rust commands available). */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
