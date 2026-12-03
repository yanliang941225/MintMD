/** Small helper wrapping tauri-plugin-store with a localStorage fallback
 *  so the UI remains usable in plain `vite dev` / browser during development. */
export async function loadJson<T>(key: string): Promise<T | null> {
  try {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("mintmd-store.json", { autoSave: true });
    const val = await store.get<T>(key);
    return val ?? null;
  } catch {
    try {
      const raw = localStorage.getItem(`mintmd:${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

export async function saveJson(key: string, value: unknown): Promise<void> {
  try {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("mintmd-store.json", { autoSave: true });
    await store.set(key, value);
    await store.save();
  } catch {
    try {
      localStorage.setItem(`mintmd:${key}`, JSON.stringify(value));
    } catch {
      /* ignore quota errors */
    }
  }
}
