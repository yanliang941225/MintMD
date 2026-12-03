/** Local image/asset storage helpers for MintMD.
 *
 *  Contract: every document gets a sibling asset folder `<docBaseName>.assets/`
 *  (Typora convention) so Markdown stays portable when the folder travels
 *  with the `.md` file. References are always relative (`doc.assets/x.png`).
 */

const SAFE_NAME_RE = /[^\w.\-]+/g;

/** `20261203-115500` timestamp used in asset filenames. */
export function stamp(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

/** Sanitize an extension such as `.PNG` → `png`; unknown → `png`. */
export function normalizeExt(ext: string): string {
  const clean = ext.replace(/^\./, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean || "png";
}

/** Build a collision-resistant asset filename: `img-<stamp>-<rand>.<ext>`. */
export function makeAssetFileName(
  ext: string,
  now: Date = new Date(),
  rand: string = Math.random().toString(36).slice(2, 6),
): string {
  return `img-${stamp(now)}-${rand}.${normalizeExt(ext)}`;
}

/** Sanitize a fallback name derived from the original file. */
export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(SAFE_NAME_RE, "_").replace(/^_+|_+$/g, "").slice(0, 64);
  return cleaned || "image";
}

export interface AssetLocation {
  /** Absolute directory that stores the assets. */
  dirPath: string;
  /** Prefix used inside Markdown, e.g. `notes.assets`. */
  refPrefix: string;
}

/**
 * Resolve where assets for a document live.
 * `null` means the document has not been saved yet — caller must save first.
 */
export function assetLocationFor(
  docPath: string | null | undefined,
): AssetLocation | null {
  if (!docPath) return null;
  const normalized = docPath.replace(/\\/g, "/");
  const slash = normalized.lastIndexOf("/");
  const dir = slash >= 0 ? docPath.slice(0, slash + 1) : "";
  const file = slash >= 0 ? normalized.slice(slash + 1) : normalized;
  const dot = file.lastIndexOf(".");
  const base = dot > 0 ? file.slice(0, dot) : file;
  if (!base) return null;
  return {
    dirPath: `${dir}${base}.assets`,
    refPrefix: `${base}.assets`,
  };
}

/** Markdown/HTML reference for a stored asset. */
export function assetRef(loc: AssetLocation, fileName: string): string {
  return `${loc.refPrefix}/${fileName}`;
}
