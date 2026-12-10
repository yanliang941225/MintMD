import type { UpdateInfo } from "../types";

/** Default GitHub repo (owner/repo) whose Releases feed update checks. */
export const DEFAULT_GITHUB_REPO = "yanliang941225/MintMD";

/** Parse "v1.2.3" → [1, 2, 3]. */
function parseVersion(v: string): number[] {
  return v
    .replace(/^v/i, "")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
}

/** True when `candidate` is a strictly newer release than `current`. */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** The banner shows until the user skips that version (or a newer one lands). */
export function shouldShowUpdateBanner(
  info: UpdateInfo | null,
  skipped: string,
): boolean {
  if (!info) return false;
  if (skipped && !isNewer(info.version, skipped)) return false;
  return true;
}

/**
 * Check the GitHub Releases feed for a version newer than the running one.
 * Returns `null` when there is nothing to update (up to date, no repo, no
 * releases, or the request failed — callers treat null as "stay quiet").
 */
export async function checkForUpdates(repo: string): Promise<UpdateInfo | null> {
  const slug = (repo.trim() || DEFAULT_GITHUB_REPO)
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\/+$/, "");
  if (!slug) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  const current = await invoke<string>("app_version");
  const res = await invoke<{ status: number; body: string }>("http_request", {
    url: `https://api.github.com/repos/${slug}/releases/latest`,
    method: "GET",
    // GitHub rejects requests without a User-Agent (403), and reqwest
    // sends none by default — set it explicitly.
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": `MintMD/${current}`,
    },
    body: "",
    timeoutSec: 15,
  });
  if (res.status !== 200) return null;
  let rel: {
    tag_name?: string;
    body?: string;
    html_url?: string;
    assets?: { name: string; browser_download_url: string }[];
  };
  try {
    rel = JSON.parse(res.body);
  } catch {
    return null;
  }
  const tag = rel.tag_name ?? "";
  const version = tag.replace(/^v/i, "");
  if (!version || !isNewer(version, current)) return null;
  return {
    version: tag,
    notes: rel.body ?? "",
    htmlUrl: rel.html_url ?? "",
    assets: (rel.assets ?? []).map((a) => ({
      name: a.name,
      url: a.browser_download_url,
    })),
  };
}

/** Choose the installer asset for this platform. */
export function pickInstallerAsset(
  assets: { name: string; url: string }[],
): { name: string; url: string } | null {
  const plat = `${navigator.platform} ${navigator.userAgent}`.toLowerCase();
  const find = (preds: ((n: string) => boolean)[]) => {
    for (const p of preds) {
      const hit = assets.find((a) => p(a.name.toLowerCase()));
      if (hit) return hit;
    }
    return null;
  };
  if (plat.includes("mac") || plat.includes("darwin")) {
    return find([
      (n) => n.endsWith(".dmg") && n.includes("universal"),
      (n) => n.endsWith(".dmg") && n.includes("arm64"),
      (n) => n.endsWith(".dmg"),
    ]);
  }
  if (plat.includes("win")) {
    return find([(n) => n.endsWith(".exe"), (n) => n.endsWith(".msi")]);
  }
  return find([(n) => n.endsWith(".appimage"), (n) => n.endsWith(".deb")]);
}

/**
 * Download the platform installer into the Downloads folder and open it.
 * Falls back to the release page when no matching asset exists.
 * Throws on network failure — callers decide how loudly to say it.
 */
export async function downloadUpdate(
  info: UpdateInfo,
  onProgress?: (frac: number) => void,
): Promise<string | null> {
  const { invoke, Channel } = await import("@tauri-apps/api/core");
  const asset = pickInstallerAsset(info.assets);
  if (!asset) {
    if (info.htmlUrl) await invoke("open_external", { target: info.htmlUrl });
    return null;
  }
  const channel = new Channel<number>((frac) => onProgress?.(frac));
  const path = await invoke<string>("download_installer", {
    url: asset.url,
    filename: asset.name,
    onProgress: channel,
  });
  // Open the bundle, then quit the running app so it can be replaced on the
  // next launch.
  await invoke("open_installer_and_quit", { target: path });
  return path;
}
