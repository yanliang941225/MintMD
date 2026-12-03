import { AiConfig, AiMessage } from "../types";

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface StreamHandlers {
  onDelta: (text: string) => void;
  onDone: (full: string) => void;
  onError: (err: string) => void;
}

/**
 * Call an OpenAI-compatible chat completions endpoint.
 * The Rust `ai_request` command is the primary transport (handles CORS/CSP).
 * It returns the raw HTTP body: either SSE `data:` lines when `stream:true`,
 * or a JSON completion. We parse both here instead of falling back to fetch
 * (which would fire a duplicate request and hit CSP for custom base URLs).
 */
export async function streamChat(
  config: AiConfig,
  turns: ChatTurn[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  void signal;
  const body = {
    model: config.model,
    temperature: config.temperature,
    max_tokens: config.maxTokens,
    stream: true,
    messages: turns,
  };

  const url = `${config.baseUrl.replace(/\/$/, "")}/chat/completions`;

  let raw: string;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    raw = await invoke<string>("ai_request", {
      url,
      apiKey: config.apiKey,
      body: JSON.stringify(body),
    });
  } catch (e) {
    // Running outside Tauri (plain vite dev): use fetch.
    await fetchStream(url, config, body, handlers, signal);
    void e;
    return;
  }

  parseCompletionBody(raw, handlers);
}

export function parseCompletionBody(raw: string, handlers: StreamHandlers): void {
  const trimmed = raw.trim();

  // Try JSON first — a completion's *content* may itself contain "data:",
  // so a substring heuristic would misroute it into the SSE branch.
  try {
    const parsed = JSON.parse(trimmed) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = parsed.choices?.[0]?.message?.content ?? "";
    if (text) handlers.onDelta(text);
    handlers.onDone(text);
    return;
  } catch {
    /* not a single JSON document — try SSE */
  }

  // SSE stream: lines like `data: {...}` / `data: [DONE]`
  let full = "";
  let sawData = false;
  for (const line of trimmed.split("\n")) {
    const l = line.trim();
    if (!l.startsWith("data:")) continue;
    sawData = true;
    const data = l.slice(5).trim();
    if (data === "[DONE]") continue;
    try {
      const json = JSON.parse(data) as {
        choices?: { delta?: { content?: string }; message?: { content?: string } }[];
      };
      const delta =
        json.choices?.[0]?.delta?.content ??
        json.choices?.[0]?.message?.content ??
        "";
      if (delta) {
        full += delta;
        handlers.onDelta(delta);
      }
    } catch {
      /* ignore keep-alives / malformed chunks */
    }
  }
  if (!sawData && !full) {
    handlers.onError(trimmed.slice(0, 300));
    return;
  }
  handlers.onDone(full);
}

async function fetchStream(
  url: string,
  config: AiConfig,
  body: unknown,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text();
      handlers.onError(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
      return;
    }
    const text = await res.text();
    parseCompletionBody(text, handlers);
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
    handlers.onError(String(e));
  }
}


export function buildSystemPrompt(docMarkdown: string): string {
  return [
    "你是 MintMD 内置的写作助手，帮助用户撰写、修改、翻译和理解 Markdown 文档。",
    "回答使用用户的语言（默认中文），简洁、可操作；输出 Markdown。",
    "若用户要求修改文档，请直接给出修改后的文本，不要过多解释。",
    docMarkdown
      ? `当前文档内容如下：\n---\n${docMarkdown.slice(0, 12000)}\n---`
      : "当前文档为空。",
  ].join("\n\n");
}

export const SELECTION_PROMPTS: Record<string, (sel: string) => string> = {
  rewrite: (s) => `请改写以下文本，保持原意，使表达更流畅自然：\n\n${s}`,
  polish: (s) => `请润色以下文本，提升文采与节奏，但不要改变事实：\n\n${s}`,
  expand: (s) => `请扩写以下文本，补充细节与论据，保持风格一致：\n\n${s}`,
  condense: (s) => `请压缩以下文本，保留核心信息，删除冗余：\n\n${s}`,
  "translate-en": (s) => `请将以下文本翻译为英文，保持 Markdown 格式：\n\n${s}`,
  "translate-zh": (s) => `请将以下文本翻译为中文，保持 Markdown 格式：\n\n${s}`,
  explain: (s) => `请用通俗的语言解释以下文本的含义：\n\n${s}`,
  grammar: (s) => `请修正以下文本的语法和错别字，只输出修正后的文本：\n\n${s}`,
};

export function messagesToTurns(messages: AiMessage[]): ChatTurn[] {
  return messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));
}
