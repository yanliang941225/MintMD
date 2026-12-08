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

/** A newer GitHub release ready to download. */
export interface UpdateInfo {
  /** Release tag, e.g. "v0.2.0". */
  version: string;
  /** Release notes (markdown). */
  notes: string;
  /** Release page URL. */
  htmlUrl: string;
  assets: { name: string; url: string }[];
}

/** Editor surface mode: reading / WYSIWYG / markdown source / source+preview split. */
export type ViewMode = "read" | "write" | "source" | "split";

export interface AppSettings {
  theme: ThemeMode;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  autoSave: boolean;
  spellcheck: boolean;
  focusMode: boolean;
  typewriterMode: boolean;
  /** Warm-tinted reading surface to reduce eye strain. */
  eyeCare: boolean;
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
  /** GitHub repo (owner/repo) whose Releases feed update checks; empty = off. */
  updateRepo: string;
  /** Latest release version the user chose to skip. */
  updateSkippedVersion: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  fontSize: 17,
  lineHeight: 1.7,
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  autoSave: true,
  spellcheck: false,
  focusMode: false,
  typewriterMode: false,
  eyeCare: false,
  customCss: "",
  sidebarWidth: 240,
  aiSidebarWidth: 320,
  toolbarVisible: true,
  viewMode: "read",
  keymapOverrides: {},
  writingStyle: "default",
  updateRepo: "",
  updateSkippedVersion: "",
};

/* ===================== AI models & providers ===================== */

export type LlmProtocol = "openai" | "anthropic";

/** One real model id under a provider config. */
export interface ModelEntry {
  /** Stable id inside the profile. */
  id: string;
  /** Model id sent to the API, e.g. "gpt-4o". */
  model: string;
  /** Optional display label; falls back to `model`. */
  label?: string;
}

/**
 * A provider config ("our name"): endpoint + key, holding a list of models.
 * The chat picker shows `name` first, then `models`.
 */
export interface ModelProfile {
  id: string;
  /** User-facing name, e.g. "OpenAI 兼容" / "公司网关". */
  name: string;
  protocol: LlmProtocol;
  /** OpenAI: https://api.openai.com/v1 · Anthropic: https://api.anthropic.com */
  baseUrl: string;
  apiKey: string;
  /** Display-only: last 4 chars of the key. The real key lives in the OS keychain. */
  apiKeyLast4?: string;
  /** Display-only: whether a key is configured. */
  hasKey?: boolean;
  /** Models maintained under this config (manual or fetched from the API). */
  models: ModelEntry[];
  /** Currently selected entry in `models`. */
  activeModelId: string;
  temperature: number;
  maxTokens: number;
  /** Vision-capable — enables image attachments. */
  supportsVision: boolean;
  enabled: boolean;
}

/** The model id actually sent to the API for this profile. */
export function activeModelOf(profile: ModelProfile): string {
  return (
    profile.models.find((m) => m.id === profile.activeModelId)?.model ??
    profile.models[0]?.model ??
    ""
  );
}

export function modelLabelOf(entry: ModelEntry | undefined): string {
  return entry?.label || entry?.model || "";
}

/**
 * Ship with ZERO configured models — the seeded demo profiles all lacked
 * API keys and just cluttered the picker with entries that cannot run.
 * Users add their own from Settings → AI 模型 (catalog entries below are
 * templates that fill the form).
 */
export const DEFAULT_MODEL_PROFILES: ModelProfile[] = [];

/** Ready-to-fill config templates offered in Settings → AI 模型. */
export const MODEL_TEMPLATES: ModelProfile[] = [
  {
    id: "openai-default",
    name: "OpenAI 兼容",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    models: [
      { id: "m-gpt-4o-mini", model: "gpt-4o-mini" },
      { id: "m-gpt-4o", model: "gpt-4o" },
    ],
    activeModelId: "m-gpt-4o-mini",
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
    models: [
      { id: "m-claude-sonnet", model: "claude-sonnet-4-20250514" },
      { id: "m-claude-haiku", model: "claude-3-5-haiku-latest" },
    ],
    activeModelId: "m-claude-sonnet",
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
  /** Model reasoning / chain-of-thought, shown folded. */
  thinking?: string;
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

/* ===================== Agent extensions (MCP / Skills) ===================== */

export interface McpServerConfig {
  id: string;
  name: string;
  /** Only stdio transport for now (npx / binary commands). */
  command: string;
  args: string[];
  env: Record<string, string>;
  enabled: boolean;
  /** One-line description for the UI. */
  description?: string;
}

export type SkillId = string;

export interface SkillConfig {
  id: SkillId;
  name: string;
  description: string;
  /** Markdown instructions injected into the system prompt when enabled. */
  content: string;
  enabled: boolean;
  builtin: boolean;
}

export interface AgentExtensions {
  mcpServers: McpServerConfig[];
  skills: SkillConfig[];
}

/** Built-in recommendations — one-click install from settings. */
export const RECOMMENDED_MCP: McpServerConfig[] = [
  {
    id: "mcp-filesystem",
    name: "文件系统",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "."],
    env: {},
    enabled: true,
    description: "读写工作区文件，Agent 可直接查阅资料",
  },
  {
    id: "mcp-memory",
    name: "长期记忆",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"],
    env: {},
    enabled: false,
    description: "跨会话记住偏好与项目背景",
  },
  {
    id: "mcp-sequential-thinking",
    name: "结构化思考",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
    env: {},
    enabled: false,
    description: "把复杂问题拆成可验证的推理链",
  },
  {
    id: "mcp-pdf",
    name: "PDF 文档",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-pdf"],
    env: {},
    enabled: false,
    description: "从 PDF 提取文字，辅助阅读与引用",
  },
  {
    id: "mcp-github",
    name: "GitHub",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    env: { GITHUB_TOKEN: "" },
    enabled: false,
    description: "读写仓库与 Issue（需配置 Token）",
  },
  {
    id: "mcp-puppeteer",
    name: "浏览器自动化",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-puppeteer"],
    env: {},
    enabled: false,
    description: "打开网页、截图、点击填表",
  },
  {
    id: "mcp-brave-search",
    name: "Brave 搜索",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-brave-search"],
    env: { BRAVE_API_KEY: "" },
    enabled: false,
    description: "联网搜索（需 Brave API Key）",
  },
  {
    id: "mcp-postgres",
    name: "PostgreSQL",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost:5432/mydb"],
    env: {},
    enabled: false,
    description: "只读查询 Postgres 数据库（把连接串换成你的库）",
  },
];

export const BUILTIN_SKILLS: SkillConfig[] = [
  {
    id: "skill-academic",
    name: "学术写作",
    description: "论文结构、学术语体与审稿人视角",
    builtin: true,
    enabled: true,
    content: [
      "### 学术写作技能",
      "- 论文遵循 IMRaD：摘要（目的/方法/结果/结论）→ 引言（背景→不足→贡献→结构）→ 相关工作 → 方法 → 实验 → 结论。",
      "- 学术语体：客观、精确、克制；避免夸张与口语；中文用书面语，英文用正式学术英语。",
      "- 避免 AI 腔套话：少用「总而言之」「值得注意的是」「在当今社会」等空话。",
      "- 段落有主题句，前后衔接；每章结尾给一句承上启下。",
      "- 引用建议用 [n] 或 (作者, 年份)，提醒用户补充参考文献。",
    ].join("\n"),
  },
  {
    id: "skill-polish",
    name: "中文润色",
    description: "中文书面表达打磨与简洁",
    builtin: true,
    enabled: true,
    content: [
      "### 中文润色技能",
      "- 书面、简洁、准确；删冗余与重复修饰（如「进行了一次彻底的全面检查」→「彻底检查」）。",
      "- 长句拆短，主动语态优先；一句话只说一件事；术语前后统一。",
      "- 去掉空洞套话与程度副词堆砌（「非常特别极其」只留一个）。",
      "- 保持原意与事实不变，只改善表达；不确定的信息不要替用户改写或补全。",
      "- 输出直接给润色后的文本；标题、列表等段落结构原样保留。",
    ].join("\n"),
  },
  {
    id: "skill-paraphrase",
    name: "降重改写",
    description: "同义改写显著降低重复率",
    builtin: true,
    enabled: false,
    content: [
      "### 降重改写技能",
      "- 四种手法叠加：同义替换、句式重构、语序调整、主被动互换；连续短句可合并，长句可拆分。",
      "- 保留专业术语与数字、公式、引用标记，只动表达不动事实。",
      "- 中文避免欧化长定语；英文避免连续三个以上相同开头的句子。",
      "- 直接输出改写后的文本，不要解释、不要标注改动点。",
    ].join("\n"),
  },
  {
    id: "skill-translation",
    name: "翻译规范",
    description: "中英互译的学术与专业规范",
    builtin: true,
    enabled: false,
    content: [
      "### 翻译规范技能",
      "- 自动识别源语言，译为目标语言；保留 Markdown 结构。",
      "- 术语一致性：首次出现给出括号注释（如：大语言模型（LLM））。",
      "- 中文→英文用正式学术英语，避免直译腔；英文→中文用规范书面语。",
    ].join("\n"),
  },
];

export interface AiSettings {
  profiles: ModelProfile[];
  activeProfileId: string;
  permissions: PermissionConfig;
  /** Agent mode on (tool use) vs plain chat. */
  agentMode: boolean;
  /** Multi-question queue + insert mode. */
  chatQueue: {
    enabled: boolean;
    /** chat = answer in sidebar only; insert = also write into the document. */
    mode: "chat" | "insert";
  };
  /** MCP servers + skills. */
  extensions: AgentExtensions;
  /** Where pasted/dropped images are stored. */
  imageHost: ImageHostSettings;
  /** Ids of one-shot default migrations already applied (see stores/settings.ts). */
  migrations?: string[];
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
  chatQueue: { enabled: true, mode: "insert" },
  extensions: {
    // Start clean — nothing is installed until the user opts in
    // from the recommended catalog in Settings → Agent 扩展.
    mcpServers: [],
    skills: [],
  },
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
