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
 * Prefers the Rust proxy (`ai_request`) when available so CSP stays tight;
 * falls back to fetch for plain `vite dev` in the browser.
 */
export async function streamChat(
  config: AiConfig,
  turns: ChatTurn[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const body = {
    model: config.model,
    temperature: config.temperature,
    max_tokens: config.maxTokens,
    stream: true,
    messages: turns,
  };

  const url = `${config.baseUrl.replace(/\/$/, "")}/chat/completions`;

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const result = await invoke<string>("ai_request", {
      url,
      apiKey: config.apiKey,
      body: JSON.stringify(body),
    });
    // Non-streaming JSON fallback path via Rust
    const parsed = JSON.parse(result) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = parsed.choices?.[0]?.message?.content ?? "";
    handlers.onDelta(text);
    handlers.onDone(text);
    return;
  } catch {
    /* fall through to fetch */
  }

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
    if (!res.body) {
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = data.choices?.[0]?.message?.content ?? "";
      handlers.onDelta(text);
      handlers.onDone(text);
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = "";
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") {
          handlers.onDone(full);
          return;
        }
        try {
          const json = JSON.parse(data) as {
            choices?: { delta?: { content?: string } }[];
          };
          const delta = json.choices?.[0]?.delta?.content ?? "";
          if (delta) {
            full += delta;
            handlers.onDelta(delta);
          }
        } catch {
          /* ignore keep-alives */
        }
      }
    }
    handlers.onDone(full);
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
