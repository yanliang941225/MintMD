export type ThemeMode = "system" | "light" | "dark";

/** Writing style preset for the document surface (Typora-like themes). */
export type WritingStyle =
  | "default"
  | "github"
  | "newsprint"
  | "pixyll"
  | "night"
  | "minimal";

export const WRITING_STYLES: { id: WritingStyle; label: string }[] = [
  { id: "default", label: "默认" },
  { id: "github", label: "GitHub" },
  { id: "newsprint", label: "Newsprint" },
  { id: "pixyll", label: "Pixyll" },
  { id: "night", label: "夜读" },
  { id: "minimal", label: "极简" },
];

/** Editor surface mode: WYSIWYG / markdown source / source+preview split. */
export type ViewMode = "write" | "source" | "split";

export interface AppSettings {
  theme: ThemeMode;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  autoSave: boolean;
  spellcheck: boolean;
  focusMode: boolean;
  typewriterMode: boolean;
  customCss: string;
  sidebarWidth: number;
  aiSidebarWidth: number;
  /** Toolbar stays visible by default across all view modes. */
  toolbarVisible: boolean;
  /** Last used view mode, restored on launch. */
  viewMode: ViewMode;
  /** User shortcut overrides keyed by action id (null = unbound). */
  keymapOverrides: Record<string, string | null>;
  /** Writing style preset for the document surface. */
  writingStyle: WritingStyle;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  fontSize: 17,
  lineHeight: 1.75,
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  autoSave: true,
  spellcheck: false,
  focusMode: false,
  typewriterMode: false,
  customCss: "",
  sidebarWidth: 240,
  aiSidebarWidth: 320,
  toolbarVisible: true,
  viewMode: "write",
  keymapOverrides: {},
  writingStyle: "default",
};

/* ===================== AI models & providers ===================== */

export type LlmProtocol = "openai" | "anthropic";

export interface ModelProfile {
  id: string;
  /** User-facing name, e.g. "GPT-4o 主力". */
  name: string;
  protocol: LlmProtocol;
  /** OpenAI: https://api.openai.com/v1 · Anthropic: https://api.anthropic.com */
  baseUrl: string;
  apiKey: string;
  /** Model id, e.g. "gpt-4o" / "claude-sonnet-4-20250514". */
  model: string;
  /** Display-only: last 4 chars of the key. The real key lives in the OS keychain. */
  apiKeyLast4?: string;
  /** Display-only: whether a key is configured. */
  hasKey?: boolean;
  temperature: number;
  maxTokens: number;
  /** Vision-capable — enables image attachments. */
  supportsVision: boolean;
  enabled: boolean;
}

export const DEFAULT_MODEL_PROFILES: ModelProfile[] = [
  {
    id: "openai-default",
    name: "OpenAI 兼容",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    model: "gpt-4o-mini",
    temperature: 0.7,
    maxTokens: 4096,
    supportsVision: true,
    enabled: true,
  },
  {
    id: "anthropic-default",
    name: "Anthropic 兼容",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com",
    apiKey: "",
    model: "claude-sonnet-4-20250514",
    temperature: 0.7,
    maxTokens: 4096,
    supportsVision: true,
    enabled: true,
  },
];

/* ===================== Permissions ===================== */

export type PermissionMode = "allow" | "ask" | "deny";

export interface PermissionConfig {
  /** Edit the currently open Markdown document. */
  editDocument: PermissionMode;
  /** Read / list files in the workspace. */
  readFiles: PermissionMode;
  /** Write or create files inside the workspace. */
  writeFiles: PermissionMode;
  /** Execute shell commands. */
  runCommand: PermissionMode;
  /** Regex list; matching commands run without asking when runCommand=ask. */
  commandAllowlist: string[];
  /** Path prefixes auto-allowed for writeFiles when it is "ask". */
  pathAllowlist: string[];
}

export const DEFAULT_PERMISSIONS: PermissionConfig = {
  editDocument: "allow",
  readFiles: "allow",
  writeFiles: "ask",
  runCommand: "ask",
  commandAllowlist: ["^ls\\b", "^cat\\b", "^pwd$", "^echo\\b"],
  pathAllowlist: ["**/*.assets/**"],
};

/* ===================== Chat / Agent ===================== */

export interface ChatImage {
  dataUrl: string;
  mimeType: string;
  name: string;
}

/** Any file attached to an agent message (image, text, or other). */
export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  /** Previewable data URL (images), or a short data URL for tiny files. */
  dataUrl: string;
  kind: "image" | "text" | "other";
  /** Decoded text for text-like files. */
  textContent?: string;
}

export type ToolCallStatus =
  | "pending"
  | "awaiting-permission"
  | "running"
  | "done"
  | "error"
  | "denied";

export interface ToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: ToolCallStatus;
  result?: string;
  error?: string;
}

export type ChatRole = "user" | "assistant" | "tool" | "system";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  images?: ChatImage[];
  /** Non-image attachments kept with the message. */
  attachments?: ChatAttachment[];
  toolCalls?: ToolCallRecord[];
  streaming?: boolean;
  error?: string;
  modelId?: string;
}

/** A saved multi-turn agent conversation. */
export interface ChatSession {
  id: string;
  /** Auto-derived from the first user message (editable). */
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  /** Model profile used most recently. */
  modelId?: string;
  /** True when pinned to the top of the list. */
  pinned?: boolean;
}

export interface AiSettings {
  profiles: ModelProfile[];
  activeProfileId: string;
  permissions: PermissionConfig;
  /** Agent mode on (tool use) vs plain chat. */
  agentMode: boolean;
  /** Where pasted/dropped images are stored. */
  imageHost: ImageHostSettings;
}

/** Where images are stored: local assets folder or a remote host / OSS. */
export interface ImageHostSettings {
  /** "local" | "s3" | "smms" | "lsky" */
  active: string;
  /** Non-secret per-provider config. Secrets live in the keychain. */
  configs: Record<string, Record<string, string | number | boolean>>;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  profiles: DEFAULT_MODEL_PROFILES,
  activeProfileId: "openai-default",
  permissions: DEFAULT_PERMISSIONS,
  agentMode: true,
  imageHost: {
    active: "local",
    configs: {
      s3: {
        endpoint: "",
        region: "",
        bucket: "",
        accessKeyId: "",
        publicUrl: "",
        keyPrefix: "mintmd",
        pathStyle: false,
      },
      smms: {},
      lsky: { apiUrl: "" },
    },
  },
};

/* ===================== Files & workspace ===================== */

export interface OpenFile {
  id: string;
  path: string | null;
  name: string;
  content: string;
  dirty: boolean;
  cursor: number | null;
}

export interface OutlineItem {
  id: string;
  level: number;
  text: string;
  pos: number;
}

export type SelectionAiAction =
  | "rewrite"
  | "polish"
  | "expand"
  | "condense"
  | "translate-en"
  | "translate-zh"
  | "explain"
  | "grammar";

export type ExportFormat = "html" | "pdf" | "docx" | "md";
