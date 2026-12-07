import { assetLocationFor, assetRef, makeAssetFileName, normalizeExt } from "./assets";
import { ensureActiveDocPath } from "./doc-actions";
import { isTauri, writeBinaryFile } from "./tauri";

export interface StoredImage {
  /** Portable Markdown reference (local relative path) or public URL. */
  ref: string;
  /** Absolute path on disk (null for remote hosts). */
  filePath: string | null;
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

/** Collapse `.`/`..` segments — the asset protocol rejects traversal paths. */
function normalizeFsPath(p: string): string {
  const s = p.replace(/\\/g, "/");
  const isAbs = s.startsWith("/");
  const out: string[] = [];
  for (const seg of s.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      out.pop();
      continue;
    }
    out.push(seg);
  }
  return (isAbs ? "/" : "") + out.join("/");
}

/** Resolve a Markdown `ref` (relative) against the active document path. */
export async function refToDisplayUrl(
  ref: string,
  docPath: string | null | undefined,
): Promise<string> {
  if (!ref) return ref;
  if (/^(https?:|data:|asset:|file:)/.test(ref)) return ref;
  const norm = ref.replace(/\\/g, "/");
  if (/^([a-zA-Z]:)?\//.test(norm)) return toDisplayUrl(normalizeFsPath(norm));
  if (!docPath) return ref;
  const normalized = docPath.replace(/\\/g, "/");
  const dir = normalized.slice(0, normalized.lastIndexOf("/") + 1);
  return toDisplayUrl(normalizeFsPath(`${dir}${ref}`));
}

/**
 * Save an image using the configured storage channel:
 * remote image host / OSS when set, otherwise the document's local assets.
 */
export async function storeImageFile(file: File): Promise<StoredImage | null> {
  const { useSettings } = await import("../stores/settings");
  const { getHostProvider } = await import("../hosts/registry");
  const { loadHostSecrets } = await import("../stores/settings");

  const host = useSettings.getState().ai.imageHost;
  const provider = host.active !== "local" ? getHostProvider(host.active) : undefined;

  if (provider) {
    const secrets = await loadHostSecrets(provider.id);
    const cfg = host.configs[provider.id] ?? {};
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await provider.upload(
      { bytes, filename: file.name || "image.png", mimeType: file.type || "image/png" },
      cfg,
      secrets,
    );
    return {
      ref: result.url,
      filePath: null,
      displayUrl: result.url,
    };
  }

  // ---- local assets (default) ----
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


/** Overwrite (or create) an image asset with new PNG bytes. */
export async function saveImageBytes(
  bytes: Uint8Array,
  opts: { filePath?: string | null; ref?: string | null },
): Promise<{ filePath: string; displayUrl: string; ref: string }> {
  const { assetLocationFor, assetRef, makeAssetFileName } = await import("./assets");
  const { writeBinaryFile, isTauri } = await import("./tauri");
  const { ensureActiveDocPath } = await import("./doc-actions");

  // Prefer overwriting the original file so markdown refs stay valid.
  if (opts.filePath) {
    await writeBinaryFile(opts.filePath, bytes);
    return {
      filePath: opts.filePath,
      displayUrl: await toDisplayUrl(opts.filePath) + `?v=${Date.now()}`,
      ref: opts.ref ?? opts.filePath,
    };
  }

  // Otherwise store under the active document's assets folder.
  const docPath = await ensureActiveDocPath();
  const loc = assetLocationFor(docPath);
  if (!loc) throw new Error("无法确定文档位置，无法保存图片");
  const name = makeAssetFileName("png");
  const filePath = `${loc.dirPath}/${name}`;
  await writeBinaryFile(filePath, bytes);
  void isTauri;
  return {
    filePath,
    displayUrl: await toDisplayUrl(filePath),
    ref: assetRef(loc, name),
  };
}


/** Capture a screenshot (region or fullscreen) and store it like a pasted image. */
export async function captureAndStoreImage(
  mode: "region" | "fullscreen",
): Promise<StoredImage | null> {
  const { invoke } = await import("@tauri-apps/api/core");
  const path = await invoke<string>("capture_screenshot", { mode });
  if (!path) return null;
  const { readBinaryFile } = await import("./tauri");
  const bytes = await readBinaryFile(path);
  const file = new File([bytes as unknown as BlobPart], "screenshot.png", {
    type: "image/png",
  });
  const stored = await storeImageFile(file);
  return stored;
}
