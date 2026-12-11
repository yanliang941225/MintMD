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
/** Global cap — bounds mintmd-store.json no matter how many docs accumulate. */
const MAX_TOTAL_VERSIONS = 800;
/** Snapshots older than this are dropped on every prune. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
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

/**
 * The single pruning policy: expire old snapshots, keep the newest N per
 * document, then enforce a global cap (the list is newest-first, so
 * slicing keeps the freshest entries). Runs on every write and at startup.
 */
function pruneList(list: DocVersion[]): DocVersion[] {
  const now = Date.now();
  let out = list.filter((v) => now - v.timestamp <= MAX_AGE_MS);
  const perDoc = new Map<string, number>();
  out = out.filter((v) => {
    const n = (perDoc.get(v.docKey) ?? 0) + 1;
    perDoc.set(v.docKey, n);
    return n <= MAX_VERSIONS_PER_DOC;
  });
  if (out.length > MAX_TOTAL_VERSIONS) out = out.slice(0, MAX_TOTAL_VERSIONS);
  return out;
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
  store.versions = pruneList(store.versions);

  await saveStore(store);
  return version.id;
}

/**
 * Apply the pruning policy without adding a snapshot. Called once at app
 * startup so snapshots of documents that are never written to again still
 * expire and the global cap holds.
 * Returns how many entries were removed.
 */
export async function pruneVersions(): Promise<number> {
  const store = await loadStore();
  const next = pruneList(store.versions);
  const removed = store.versions.length - next.length;
  if (removed > 0) await saveStore({ versions: next });
  return removed;
}

/**
 * Drop history whose source document is gone: deleted files (checked on
 * disk — a merely closed file must keep its history) and untitled drafts
 * that are no longer open (the workspace never persists them, so their
 * content is unrecoverable and the history unreachable).
 * Returns how many entries were removed.
 */
export async function pruneOrphanVersions(opts: {
  /** True when the docKey still maps to an open document. */
  isDocOpen: (docKey: string) => boolean;
  /** File-existence probe (fs pathExists); injected for tests. */
  pathExists: (path: string) => Promise<boolean>;
}): Promise<number> {
  const store = await loadStore();
  const existsCache = new Map<string, boolean>();
  const alive: DocVersion[] = [];
  let removed = 0;
  for (const v of store.versions) {
    let keep: boolean;
    if (v.docKey.startsWith("untitled:")) {
      keep = opts.isDocOpen(v.docKey);
    } else {
      let ex = existsCache.get(v.docKey);
      if (ex === undefined) {
        ex = await opts.pathExists(v.docKey);
        existsCache.set(v.docKey, ex);
      }
      keep = ex;
    }
    if (keep) alive.push(v);
    else removed += 1;
  }
  const next = pruneList(alive);
  removed += alive.length - next.length;
  if (removed > 0) await saveStore({ versions: next });
  return removed;
}

/** Remove every snapshot of one document (history panel action). */
export async function clearVersions(docKey: string): Promise<void> {
  const store = await loadStore();
  store.versions = store.versions.filter((v) => v.docKey !== docKey);
  await saveStore(store);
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
