import { create } from "zustand";
import { OpenFile } from "../types";
import { readTextFile, writeTextFile } from "../lib/tauri";
import { confirmDlg } from "../lib/dialogs";
import { useSettings as useSettingsStorage } from "./settings";

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function basename(p: string | null, fallback = "未命名"): string {
  if (!p) return fallback;
  const parts = p.split(/[/\\]/);
  return parts[parts.length - 1] || fallback;
}

interface WorkspaceState {
  files: OpenFile[];
  activeId: string | null;
  workspacePath: string | null;
  dirtyCount: number;

  openNew: () => string;
  openPath: (path: string) => Promise<string>;
  openFolder: (path: string) => void;
  closeFile: (id: string) => Promise<void>;
  setActive: (id: string) => void;
  setContent: (id: string, content: string) => void;
  markSaved: (id: string, path: string, content: string) => void;
  renameFile: (id: string, name: string) => void;
  saveFile: (id: string) => Promise<boolean>;
  saveFileAs: (id: string, path: string) => Promise<boolean>;
  saveAll: () => Promise<void>;
  getActive: () => OpenFile | null;
}

export const useWorkspace = create<WorkspaceState>((set, get) => ({
  files: [],
  activeId: null,
  workspacePath: null,
  dirtyCount: 0,

  openNew: () => {
    const id = uid();
    const file: OpenFile = {
      id,
      path: null,
      name: "未命名.md",
      content: "",
      dirty: false,
      cursor: null,
    };
    set((s) => ({
      files: [...s.files, file],
      activeId: id,
    }));
    return id;
  },

  openPath: async (path) => {
    const existing = get().files.find((f) => f.path === path);
    if (existing) {
      set({ activeId: existing.id });
      return existing.id;
    }
    const content = await readTextFile(path);
    // A concurrent openPath for the same path may have landed while reading —
    // reuse its tab instead of creating a duplicate (JS continuations after
    // await are atomic, so this re-check + set cannot interleave).
    const dup = get().files.find((f) => f.path === path);
    if (dup) {
      set({ activeId: dup.id });
      return dup.id;
    }
    const id = uid();
    const file: OpenFile = {
      id,
      path,
      name: basename(path),
      content,
      dirty: false,
      cursor: null,
    };
    set((s) => ({
      files: [...s.files, file],
      activeId: id,
    }));
    return id;
  },

  openFolder: (path) => set({ workspacePath: path }),

  closeFile: async (id) => {
    const file = get().files.find((f) => f.id === id);
    if (!file) return;
    if (file.dirty) {
      // autoSave ON + already on disk → save silently and close.
      const autoSave = useSettingsStorage.getState().settings.autoSave;
      if (autoSave && file.path) {
        await writeTextFile(file.path, file.content);
      } else {
        // Never silently discard unsaved work.
        const label = file.path ?? file.name;
        const ok = await confirmDlg(`「${label}」有未保存的修改，仍要关闭吗？`);
        if (!ok) return;
      }
    }
    set((s) => {
      const files = s.files.filter((f) => f.id !== id);
      let activeId = s.activeId;
      if (activeId === id) {
        activeId = files.length ? files[files.length - 1].id : null;
      }
      return {
        files,
        activeId,
        dirtyCount: files.filter((f) => f.dirty).length,
      };
    });
  },

  setActive: (id) => set({ activeId: id }),

  setContent: (id, content) =>
    set((s) => {
      const files = s.files.map((f) =>
        f.id === id ? { ...f, content, dirty: true } : f,
      );
      return {
        files,
        dirtyCount: files.filter((f) => f.dirty).length,
      };
    }),

  markSaved: (id, path, content) =>
    set((s) => ({
      files: s.files.map((f) =>
        f.id === id
          ? {
              ...f,
              path,
              content,
              dirty: false,
              name: basename(path, f.name),
            }
          : f,
      ),
      dirtyCount: s.files.filter((f) => f.id !== id && f.dirty).length,
    })),

  saveFile: async (id) => {
    const file = get().files.find((f) => f.id === id);
    if (!file) return false;
    if (!file.path) return false;
    await writeTextFile(file.path, file.content);
    get().markSaved(id, file.path, file.content);
    return true;
  },

  renameFile: (id, name) =>
    set((s) => ({
      files: s.files.map((f) => (f.id === id ? { ...f, name } : f)),
    })),

  saveFileAs: async (id, path) => {
    const file = get().files.find((f) => f.id === id);
    if (!file) return false;
    await writeTextFile(path, file.content);
    get().markSaved(id, path, file.content);
    return true;
  },

  saveAll: async () => {
    const { files } = get();
    for (const f of files) {
      if (f.dirty && f.path) {
        await writeTextFile(f.path, f.content);
        get().markSaved(f.id, f.path, f.content);
      }
    }
  },

  getActive: () => {
    const { files, activeId } = get();
    return files.find((f) => f.id === activeId) ?? null;
  },
}));
