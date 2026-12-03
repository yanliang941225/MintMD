import { create } from "zustand";
import {
  AiSettings,
  AppSettings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_SETTINGS,
  ThemeMode,
} from "../types";
import { loadJson, saveJson } from "../lib/persist";

const SETTINGS_KEY = "settings";
const AI_KEY = "ai";

interface SettingsState {
  ready: boolean;
  settings: AppSettings;
  ai: AiSettings;
  init: () => Promise<void>;
  setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  setTheme: (theme: ThemeMode) => void;
  setAi: (patch: Partial<AiSettings>) => void;
  resolvedTheme: "light" | "dark";
}

function resolveTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "system") {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return mode;
}

function applyTheme(theme: "light" | "dark") {
  document.documentElement.setAttribute("data-theme", theme);
}

export const useSettings = create<SettingsState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  ai: DEFAULT_AI_SETTINGS,
  resolvedTheme: "light",

  init: async () => {
    const [saved, savedAi] = await Promise.all([
      loadJson<Partial<AppSettings>>(SETTINGS_KEY),
      loadJson<Partial<AiSettings>>(AI_KEY),
    ]);
    const settings = { ...DEFAULT_SETTINGS, ...saved };
    const ai: AiSettings = {
      ...DEFAULT_AI_SETTINGS,
      ...savedAi,
      profiles: savedAi?.profiles?.length
        ? savedAi.profiles
        : DEFAULT_AI_SETTINGS.profiles,
      permissions: {
        ...DEFAULT_AI_SETTINGS.permissions,
        ...(savedAi?.permissions ?? {}),
      },
    };
    const resolvedTheme = resolveTheme(settings.theme);
    applyTheme(resolvedTheme);
    document.documentElement.style.setProperty(
      "--editor-font-size",
      `${settings.fontSize}px`,
    );
    document.documentElement.style.setProperty(
      "--editor-line-height",
      String(settings.lineHeight),
    );
    document.documentElement.style.setProperty(
      "--editor-font-family",
      settings.fontFamily,
    );
    set({ settings, ai, resolvedTheme, ready: true });

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", () => {
      const { settings: s } = get();
      if (s.theme === "system") {
        const t = resolveTheme("system");
        applyTheme(t);
        set({ resolvedTheme: t });
      }
    });
  },

  setSetting: (key, value) => {
    const settings = { ...get().settings, [key]: value };
    set({ settings });
    void saveJson(SETTINGS_KEY, settings);
    if (key === "theme") {
      const t = resolveTheme(value as ThemeMode);
      applyTheme(t);
      set({ resolvedTheme: t });
    }
    if (key === "fontSize") {
      document.documentElement.style.setProperty(
        "--editor-font-size",
        `${value as number}px`,
      );
    }
    if (key === "lineHeight") {
      document.documentElement.style.setProperty(
        "--editor-line-height",
        String(value),
      );
    }
    if (key === "fontFamily") {
      document.documentElement.style.setProperty(
        "--editor-font-family",
        value as string,
      );
    }
  },

  setTheme: (theme) => get().setSetting("theme", theme),

  setAi: (patch) => {
    const ai = { ...get().ai, ...patch };
    set({ ai });
    void saveJson(AI_KEY, ai);
  },
}));
