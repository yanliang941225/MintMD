import { assetLocationFor, assetRef, makeAssetFileName, normalizeExt } from "./assets";
import { ensureActiveDocPath } from "./doc-actions";
import { isTauri, writeBinaryFile } from "./tauri";

export interface StoredImage {
  /** Portable Markdown reference, e.g. `notes.assets/img-….png`. */
  ref: string;
  /** Absolute path on disk. */
  filePath: string;
  /** URL the webview can actually render. */
  displayUrl: string;
}

/** Turn an absolute filesystem path into a URL the webview can load. */
export async function toDisplayUrl(absPath: string): Promise<string> {
  if (!isTauri()) return absPath;
  try {
    const { convertFileSrc } = await import("@tauri-apps/api/core");
    return convertFileSrc(absPath);
  } catch {
    return absPath;
  }
}

/** Resolve a Markdown `ref` (relative) against the active document path. */
export async function refToDisplayUrl(
  ref: string,
  docPath: string | null | undefined,
): Promise<string> {
  if (!ref) return ref;
  if (/^(https?:|data:|asset:)/.test(ref)) return ref;
  if (!docPath) return ref;
  const normalized = docPath.replace(/\\/g, "/");
  const dir = normalized.slice(0, normalized.lastIndexOf("/") + 1);
  const abs = `${dir}${ref}`;
  return toDisplayUrl(abs);
}

/** Save one image file next to the active document. Null when cancelled. */
export async function storeImageFile(file: File): Promise<StoredImage | null> {
  const docPath = await ensureActiveDocPath();
  if (!docPath) return null;
  const loc = assetLocationFor(docPath);
  if (!loc) return null;

  const byName = /\.([a-z0-9]+)$/i.exec(file.name || "")?.[1];
  const byType = file.type.split("/")[1];
  const fileName = makeAssetFileName(normalizeExt(byName || byType || "png"));
  const filePath = `${loc.dirPath}/${fileName}`;
  await writeBinaryFile(filePath, new Uint8Array(await file.arrayBuffer()));
  const ref = assetRef(loc, fileName);
  return { ref, filePath, displayUrl: await toDisplayUrl(filePath) };
}

/** Open a native file picker and store the chosen image. */
export async function pickAndStoreImage(): Promise<StoredImage | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      void storeImageFile(file).then(resolve, () => resolve(null));
    };
    // no need to append to DOM; click() works detached in Chromium webviews
    input.click();
  });
}

export function canStoreLocally(): boolean {
  return isTauri();
}
