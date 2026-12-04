/**
 * Snapshot-based document version history.
 *
 * Every meaningful mutation (AI edit, import, manual save, throttled
 * auto-save) drops a snapshot so the user can restore. Snapshots are
 * capped per document to keep the store file small.
 */
import { loadJson, saveJson } from "./persist";

const STORE_KEY = "docVersions";
const MAX_VERSIONS_PER_DOC = 30;
/** Skip snapshotting gigantic documents (they'd bloat the store). */
const MAX_CONTENT_CHARS = 400_000;

export type VersionSource = "ai" | "manual" | "import" | "auto" | "restore";

export interface DocVersion {
  id: string;
  /** path or `untitled:<workspace id>` */
  docKey: string;
  timestamp: number;
  source: VersionSource;
  /** Full markdown at the time of the snapshot. */
  content: string;
  /** Optional short label (e.g. the AI instruction). */
  label?: string;
}

interface VersionStore {
  versions: DocVersion[];
}

function uid(): string {
  return Math.random().toString(36).slice(2, 11);
}

async function loadStore(): Promise<VersionStore> {
  return (await loadJson<VersionStore>(STORE_KEY)) ?? { versions: [] };
}

async function saveStore(store: VersionStore): Promise<void> {
  await saveJson(STORE_KEY, store);
}

/** Stable key for a document (path preferred). */
export function docKeyFor(path: string | null, id: string): string {
  return path ?? `untitled:${id}`;
}

/**
 * Record a snapshot. Returns the version id, or null when skipped
 * (empty content, oversized document, or identical to the last snapshot).
 */
export async function createSnapshot(opts: {
  docKey: string;
  content: string;
  source: VersionSource;
  label?: string;
}): Promise<string | null> {
  const { docKey, content, source, label } = opts;
  if (!content || content.length > MAX_CONTENT_CHARS) return null;

  const store = await loadStore();
  const docVersions = store.versions.filter((v) => v.docKey === docKey);
  const last = docVersions[0]; // newest first
  if (last && last.content === content) return null;

  const version: DocVersion = {
    id: uid(),
    docKey,
    timestamp: Date.now(),
    source,
    content,
    label,
  };
  store.versions.unshift(version);

  // prune per-document, keeping the most recent N
  let kept = 0;
  store.versions = store.versions.filter((v) => {
    if (v.docKey !== docKey) return true;
    kept += 1;
    return kept <= MAX_VERSIONS_PER_DOC;
  });

  await saveStore(store);
  return version.id;
}

/** Newest-first list of versions for a document. */
export async function listVersions(docKey: string): Promise<DocVersion[]> {
  const store = await loadStore();
  return store.versions.filter((v) => v.docKey === docKey);
}

export async function getVersion(id: string): Promise<DocVersion | null> {
  const store = await loadStore();
  return store.versions.find((v) => v.id === id) ?? null;
}

export async function deleteVersion(id: string): Promise<void> {
  const store = await loadStore();
  store.versions = store.versions.filter((v) => v.id !== id);
  await saveStore(store);
}

/** Wipe every document's history (settings escape hatch). */
export async function clearAllVersions(): Promise<void> {
  await saveStore({ versions: [] });
}

/** Relative label like "5 分钟前" for the history list. */
export function formatVersionTime(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "昨天";
  return new Date(ts).toLocaleString();
}
