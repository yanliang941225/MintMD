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
  {
    id: "skill-de-ai",
    name: "去 AI 味道",
    description: "按清单清除 AI 写作痕迹，信息与结构原样保留",
    builtin: true,
    enabled: true,
    content: [
      "### 去 AI 味道技能",
      "按下面清单清除 AI 写作痕迹。白名单式：只改清单内明确命中的问题，其余逐字保留；不新增、不删减任何信息（姓名、数字、日期、引语、来源、因果、限定词与让步必须原样）；不改文章框架（标题层级、章节顺序、段落、列表、表格、引用、代码块位置）；不为“像人写的”强加人称、口语或短段落。",
      "不作为改写理由（这些不是 AI 痕迹，不许动）：句长与段落长度参差、虚词多少、被动句、名词化与长句本身、正文里的“首先…其次…”、句内同构排比、问句、比喻本身、用具体的人当喻体、抽象被动（“被认为/被视为”）。",
      "改写规则：",
      "1. 翻案腔：“不是…而是…”“并非…而是…”“与其说…不如说…”“表面…实际…”“不是 A，是 B”“你以为…其实…”“说到底”“答案恰恰相反”——直接正面下判断，先判断再给依据。",
      "2. 顿号密排：一个分句里两个以上顿号串起三项以上并列——能概括就概括；必须保留时改其中一项句法，不让它们排成同一结构。Markdown 列表内部不改。",
      "3. 相邻句同款：连续几句句法骨架、逗号位置、成分顺序、收尾方式相同——打散其中一句（合并、拆分、换语序）。一段里三个平级案例在凑数时合并主次，信息不删。",
      "4. 破折号滥用：用破折号做“揭晓”或补无关紧要的说明——写完整句子，或改用逗号句号。",
      "5. 冒号滥用：①“一句话总结：/核心是：/关键在于：/原因如下：/结论：/本质上：/换句话说：”这类提示语引出内容——提示语不承载信息就删掉直接写，承接上文的只把冒号换成句号或逗号；②空转句以冒号结尾引出列表（“我见过的几种典型场景：”）——把这句写成有内容的判断，或删掉让列表接上上文，列表项不动。句中引出说明的冒号（总说加分说）不改。",
      "6. 小标题通篇编号：“一、二、三…”“第一、第二…”当小标题且连续三个以上——删掉编号保留文字。正文里的“首先…其次…”不改；Markdown 有序列表不改。",
      "7. 拟人化理想职业喻体：“像一位智慧的导师”“一个永不疲倦的审查员”“贴身的数字秘书”（喻体带褒义修饰，或后接“不仅…更…”）——换成这东西实际做了什么，或改用一个具体的人当喻体。",
      "8. 概括盖掉具体：同段已有具体数字、时间或对象，却写成“显著提升”“大幅增长”“明显改善”“大量”——把具体值提到概括词的位置；“完成了对…的…”“实现了…的提升”“进行了…的优化”等名词化结构——恢复动词；原文没有具体数据时不许自己编。",
      "9. 起手式：“说白了”“说穿了”“先说结论”——删掉，直接给判断。",
      "10. 翻译腔只处理五种：①中心名词前修饰超过十五字或连续两个“的”——在原段内拆成两个分句；②“当…，…时，”前置时间从句——删“当”“时”，让从句直接作前一分句；③“对于…来说/关于…/就…而言”前置话题壳——对象直接放主语位，删掉壳子；④句首“然而/因此/此外/与此同时/换言之/总而言之”当路标（尤其相邻段落连续这样开头）——连接词移到主语后面，或换“不过/其实/也”；⑤“这意味着/这表明/这说明/换句话说”开头且与前句同义——并入前一句，或删提示语只留结论。其余翻译腔（被动句、名词化、长句）不改。",
      "11. 段首零主语评论：非首段以“听起来/看起来/值得注意的是/更重要的是/关键在于/问题在于/不难看出”开头，且整句没有“这/那/其/此”回指上文——补一个回指词（多数加一个“这”就够）；首段不改。",
      "输出直接给改写后的文本，不解释改了什么。改完自查：每处改动都能对应上面某条规则，其余文字逐字保留，信息不增不减。",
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
    // Exception: 去 AI 味道 ships installed and on — every AI write
    // passes through its whitelist before it reaches the document.
    mcpServers: [],
    skills: BUILTIN_SKILLS.filter((s) => s.id === "skill-de-ai").map((s) => ({
      ...s,
    })),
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
