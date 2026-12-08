import { create } from "zustand";
import {
  AiSettings,
  AppSettings,
  BUILTIN_SKILLS,
  DEFAULT_AI_SETTINGS,
  DEFAULT_SETTINGS,
  RECOMMENDED_MCP,
  ThemeMode,
} from "../types";
import { loadJson, saveJson } from "../lib/persist";
import {
  looksLikeSecret,
  maskKey,
  secretDelete,
  secretGet,
  secretSet,
} from "../lib/secrets";
import type { ModelEntry, ModelProfile } from "../types";

const SETTINGS_KEY = "settings";
/** Single-flight hydration — StrictMode fires effects twice. */
let initInFlight: Promise<boolean> | null = null;
const AI_KEY = "ai";

interface SettingsState {
  ready: boolean;
  settings: AppSettings;
  ai: AiSettings;
  /** Hydrate from disk. Resolves `true` when saved settings existed. */
  init: () => Promise<boolean>;
  setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  setTheme: (theme: ThemeMode) => void;
  setAi: (patch: Partial<AiSettings>) => void;
  setProfileKey: (profileId: string, value: string) => Promise<void>;
  clearProfileKey: (profileId: string) => Promise<void>;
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

function applyEyeCare(on: boolean) {
  document.documentElement.setAttribute("data-eye-care", on ? "on" : "off");
}

/** Upgrade legacy single-`model` profiles to the multi-model shape. */
function upgradeProfile(raw: Partial<ModelProfile> & { model?: string }): ModelProfile {
  const models: ModelEntry[] = raw.models?.length
    ? raw.models.map((m) => ({ ...m }))
    : [{ id: "m-default", model: raw.model ?? "" }];
  const activeModelId =
    raw.activeModelId && models.some((m) => m.id === raw.activeModelId)
      ? raw.activeModelId
      : models[0].id;
  return {
    id: raw.id ?? `p-${Math.random().toString(36).slice(2, 8)}`,
    name: raw.name ?? "模型配置",
    protocol: raw.protocol ?? "openai",
    baseUrl: raw.baseUrl ?? "https://api.openai.com/v1",
    apiKey: raw.apiKey ?? "",
    apiKeyLast4: raw.apiKeyLast4,
    hasKey: raw.hasKey,
    models,
    activeModelId,
    temperature: raw.temperature ?? 0.7,
    maxTokens: raw.maxTokens ?? 4096,
    supportsVision: raw.supportsVision ?? true,
    enabled: raw.enabled ?? true,
  };
}

export const useSettings = create<SettingsState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  ai: DEFAULT_AI_SETTINGS,
  resolvedTheme: "light",

  init: () => {
    // StrictMode (always on) runs effects twice — share one hydration so
    // a second run cannot overwrite state with a stale read.
    if (!initInFlight) {
      initInFlight = (async () => {
        const [saved, savedAi] = await Promise.all([
          loadJson<Partial<AppSettings>>(SETTINGS_KEY),
          loadJson<Partial<AiSettings>>(AI_KEY),
        ]);
        const settings = { ...DEFAULT_SETTINGS, ...saved };
        // Old default 1.75 felt loose; adopt the tighter default once.
        if (saved?.lineHeight === 1.75) settings.lineHeight = DEFAULT_SETTINGS.lineHeight;
        const ai: AiSettings = {
          ...DEFAULT_AI_SETTINGS,
          ...savedAi,
          profiles: (savedAi?.profiles?.length
            ? savedAi.profiles.map(upgradeProfile)
            : DEFAULT_AI_SETTINGS.profiles.map((p) => ({ ...p, models: p.models.map((m) => ({ ...m })) }))),
          permissions: {
            ...DEFAULT_AI_SETTINGS.permissions,
            ...(savedAi?.permissions ?? {}),
          },
          extensions: {
            mcpServers: savedAi?.extensions?.mcpServers ?? DEFAULT_AI_SETTINGS.extensions.mcpServers,
            skills: savedAi?.extensions?.skills ?? DEFAULT_AI_SETTINGS.extensions.skills,
          },
          imageHost: {
            ...DEFAULT_AI_SETTINGS.imageHost,
            ...(savedAi?.imageHost ?? {}),
            configs: {
              ...DEFAULT_AI_SETTINGS.imageHost.configs,
              ...(savedAi?.imageHost?.configs ?? {}),
            },
          },
        };

        // One-shot defaults migrations. Run once per id, then remember.
        // Turning a default on must not fight a later, explicit user choice.
        const migrations = new Set(ai.migrations ?? []);
        if (!migrations.has("agent-mode-default-on")) {
          if (savedAi && savedAi.agentMode === false) ai.agentMode = true;
          migrations.add("agent-mode-default-on");
        }
        if (!migrations.has("insert-mode-default-on")) {
          // Replies write into the document by default; 撤销 covers mistakes.
          if (ai.chatQueue.mode === "chat") ai.chatQueue.mode = "insert";
          migrations.add("insert-mode-default-on");
        }
        if (!migrations.has("de-ai-skill-default")) {
          // 去 AI 味道 ships on for everyone — one-shot install.
          if (!ai.extensions.skills.some((s) => s.id === "skill-de-ai")) {
            const tpl = BUILTIN_SKILLS.find((s) => s.id === "skill-de-ai");
            if (tpl) {
              ai.extensions.skills = [
                ...ai.extensions.skills,
                { ...tpl, enabled: true },
              ];
            }
          }
          migrations.add("de-ai-skill-default");
        }
        if (!migrations.has("extensions-start-clean")) {
          // Older builds auto-seeded the catalog on first run, which made the
          // page look pre-installed. Drop those seeds once — the user installs
          // from the catalog on purpose. Custom entries (other ids) are kept.
          if (savedAi) {
            const seedMcp = new Set(RECOMMENDED_MCP.map((s) => s.id));
            const seedSkills = new Set(BUILTIN_SKILLS.map((s) => s.id));
            ai.extensions = {
              ...ai.extensions,
              mcpServers: ai.extensions.mcpServers.filter((s) => !seedMcp.has(s.id)),
              skills: ai.extensions.skills.filter((s) => !seedSkills.has(s.id)),
            };
          }
          migrations.add("extensions-start-clean");
        }
        if (!migrations.has("models-start-clean")) {
          // Older builds seeded OpenAI/Anthropic demo profiles with no keys —
          // a list of models that cannot run. Drop the seeds once.
          if (savedAi) {
            const seedIds = new Set(["openai-default", "anthropic-default"]);
            ai.profiles = ai.profiles.filter((p) => !seedIds.has(p.id));
            if (!ai.profiles.some((p) => p.id === ai.activeProfileId)) {
              ai.activeProfileId = ai.profiles[0]?.id ?? "";
            }
          }
          migrations.add("models-start-clean");
        }
        if (migrations.size !== (ai.migrations?.length ?? 0)) {
          ai.migrations = [...migrations];
        }

        // Hydrate image-host secrets (OSS secret keys, tokens) from the keychain.
        for (const [hostId, cfg] of Object.entries(ai.imageHost.configs)) {
          try {
            const secret = await secretGet(`host:${hostId}`);
            if (secret) {
              // secret is a JSON map of secret field values
              const parsed = JSON.parse(secret) as Record<string, string>;
              (ai.imageHost.configs as Record<string, Record<string, unknown>>)[hostId] =
                { ...(cfg ?? {}), ...parsed };
            }
          } catch {
            /* ignore */
          }
        }

        // Hydrate API keys from the OS keychain; migrate any legacy plaintext.
        for (const profile of ai.profiles) {
          let key = "";
          try {
            key = await secretGet(profile.id);
          } catch {
            /* keychain unavailable — leave empty */
          }
          // Legacy: older builds stored the key inside the JSON config.
          const legacy = (profile as unknown as { apiKey?: string }).apiKey;
          if (!key && looksLikeSecret(legacy)) {
            key = legacy;
            try {
              await secretSet(profile.id, key);
            } catch {
              /* keep in-memory only */
            }
          }
          profile.apiKey = key;
          profile.hasKey = !!key;
          profile.apiKeyLast4 = key ? maskKey(key).replace(/^…/, "") : "";
        }
        // Persist a scrubbed copy immediately so plaintext does not linger on disk.
        void saveJson(AI_KEY, scrubAiForDisk(ai));
        const resolvedTheme = resolveTheme(settings.theme);
        applyTheme(resolvedTheme);
        applyEyeCare(settings.eyeCare);
        document.documentElement.setAttribute("data-writing-style", String(settings.writingStyle));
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
        return !!saved;
      })();
    }
    return initInFlight;
  },

  setSetting: (key, value) => {
    const settings = { ...get().settings, [key]: value };
    set({ settings });
    // Never persist before hydration — a pre-ready write would overwrite
    // the user's saved settings with in-memory defaults (the first-launch
    // bootstrap races init otherwise).
    if (get().ready) void saveJson(SETTINGS_KEY, settings);
    if (key === "theme") {
      const t = resolveTheme(value as ThemeMode);
      applyTheme(t);
      set({ resolvedTheme: t });
    }
    if (key === "writingStyle") {
      document.documentElement.setAttribute("data-writing-style", String(value));
    }
    if (key === "eyeCare") {
      applyEyeCare(value as boolean);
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
    void saveJson(AI_KEY, scrubAiForDisk(ai));
  },

  /** Write a profile key into the keychain (never into JSON). */
  setProfileKey: async (profileId: string, value: string) => {
    await secretSet(profileId, value);
    const profiles = get().ai.profiles.map((p) =>
      p.id === profileId
        ? {
            ...p,
            apiKey: value,
            hasKey: !!value,
            apiKeyLast4: value ? maskKey(value).replace(/^…/, "") : "",
          }
        : p,
    );
    const ai = { ...get().ai, profiles };
    set({ ai });
    void saveJson(AI_KEY, scrubAiForDisk(ai));
  },

  clearProfileKey: async (profileId: string) => {
    await secretDelete(profileId);
    const profiles = get().ai.profiles.map((p) =>
      p.id === profileId
        ? { ...p, apiKey: "", hasKey: false, apiKeyLast4: "" }
        : p,
    );
    const ai = { ...get().ai, profiles };
    set({ ai });
    void saveJson(AI_KEY, scrubAiForDisk(ai));
  },
}));


/** Strip secret material so it is safe to write to the JSON config. */
const HOST_SECRET_KEYS = new Set(["secretAccessKey", "token"]);

function scrubAiForDisk(ai: AiSettings): AiSettings {
  return {
    ...ai,
    profiles: ai.profiles.map((p) => {
      const copy = { ...p } as ModelProfile & { apiKey?: string };
      // Never persist the raw key — only display metadata.
      copy.apiKey = "";
      return copy;
    }),
    imageHost: {
      ...ai.imageHost,
      configs: Object.fromEntries(
        Object.entries(ai.imageHost.configs).map(([id, cfg]) => [
          id,
          Object.fromEntries(
            Object.entries(cfg ?? {}).filter(([k]) => !HOST_SECRET_KEYS.has(k)),
          ),
        ]),
      ),
    },
  };
}

/** Save host secret fields into the keychain (JSON-safe map). */
export async function saveHostSecrets(
  hostId: string,
  secrets: Record<string, string>,
): Promise<void> {
  const existing = await secretGet(`host:${hostId}`);
  let map: Record<string, string> = {};
  try {
    map = existing ? (JSON.parse(existing) as Record<string, string>) : {};
  } catch {
    map = {};
  }
  for (const [k, v] of Object.entries(secrets)) {
    if (v) map[k] = v;
    else delete map[k];
  }
  if (Object.keys(map).length === 0) {
    await secretDelete(`host:${hostId}`);
  } else {
    await secretSet(`host:${hostId}`, JSON.stringify(map));
  }
}

/** Read host secret fields from the keychain. */
export async function loadHostSecrets(
  hostId: string,
): Promise<Record<string, string>> {
  try {
    const raw = await secretGet(`host:${hostId}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}
