/**
 * Secret storage — API keys live in the OS keychain, never in JSON config.
 *
 * - `secretSet/get/delete` go through the Rust `keyring` wrapper.
 * - In plain `vite dev` (no Tauri) we fall back to an in-memory map so the
 *   UI still works; nothing is persisted in the browser.
 * - `maskKey` produces the only form allowed on screen / in logs.
 */

const SERVICE = "MintMD";

const devMemory = new Map<string, string>();

async function tauriAvailable(): Promise<boolean> {
  try {
    const { isTauri } = await import("./tauri");
    return isTauri();
  } catch {
    return false;
  }
}

export function secretAccount(profileId: string): string {
  return `profile:${profileId}`;
}

export async function secretSet(profileId: string, value: string): Promise<void> {
  const account = secretAccount(profileId);
  if (!(await tauriAvailable())) {
    if (value) devMemory.set(account, value);
    else devMemory.delete(account);
    return;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("secret_set", { service: SERVICE, account, value });
}

export async function secretGet(profileId: string): Promise<string> {
  const account = secretAccount(profileId);
  if (!(await tauriAvailable())) {
    return devMemory.get(account) ?? "";
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("secret_get", { service: SERVICE, account });
}

export async function secretDelete(profileId: string): Promise<void> {
  await secretSet(profileId, "");
}

/**
 * Mask a secret for display: `sk-abc…wxyz` → `sk-…wxyz` (last 4 only).
 * Never returns the full key. Empty input → empty string.
 */
export function maskKey(key: string): string {
  const trimmed = (key ?? "").trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "••••••";
  return `…${trimmed.slice(-4)}`;
}

/** True when the string looks like it could be an API key (for scrubbing old configs). */
export function looksLikeSecret(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 16 &&
    /^(sk-|sk-ant-|ghp_|xoxb-|AIza)/.test(value)
  );
}
