export type ThemeMode = "system" | "light" | "dark";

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
};

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  temperature: 0.7,
  maxTokens: 2048,
};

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

export type AiRole = "user" | "assistant" | "system";

export interface AiMessage {
  id: string;
  role: AiRole;
  content: string;
  streaming?: boolean;
  error?: string;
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
