import type {
  ChatImage,
  ChatMessage,
  LlmProtocol,
  ModelProfile,
} from "../types";
import { activeModelOf } from "../types";

/* ===================== Tool schemas (shared) ===================== */

export interface ToolSchema {
  name: string;
  description: string;
  /** JSON Schema for the arguments object. */
  parameters: Record<string, unknown>;
}

export interface ToolRequest {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LlmTurnResult {
  /** Assistant text (may be empty when the model only called tools). */
  content: string;
  toolCalls: ToolRequest[];
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface StreamHandlers {
  onTextDelta: (delta: string) => void;
  /** Model reasoning (reasoning_content / thinking deltas), token by token. */
  onThinking?: (delta: string) => void;
  onToolCall?: (req: ToolRequest) => void;
  onDone: (result: LlmTurnResult) => void;
  onError: (err: string) => void;
}

/** Wire-level message we feed to the provider. */
export interface WireMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  images?: ChatImage[];
  /** OpenAI tool_call_id / Anthropic tool_use_id. */
  toolCallId?: string;
  toolCalls?: { id: string; name: string; args: Record<string, unknown> }[];
  /** Model reasoning from a previous turn (round-tripped as reasoning_content). */
  reasoning?: string;
}

export function chatToWire(messages: ChatMessage[]): WireMessage[] {
  const out: WireMessage[] = [];
  for (const m of messages) {
    if (m.role === "tool") {
      out.push({
        role: "tool" as const,
        content: m.content,
        toolCallId: (m as { toolCallId?: string }).toolCallId,
      });
      continue;
    }
    if (m.role === "assistant") {
      const toolCalls = m.toolCalls
        ?.filter((t) => t.status === "done" || t.status === "running")
        .map((t) => ({ id: t.id, name: t.name, args: t.args }));
      const reasoning = m.thinking?.trim() ? m.thinking : undefined;
      // A hollow assistant (cancelled turn, thinking-only without
      // reasoning round-trip, denied tools) makes providers reject the
      // whole request: "assistant must provide content, reasoning_content
      // or tool_calls". Drop it — the chat store never pairs it with
      // tool-result messages, so nothing is orphaned.
      if (!m.content?.trim() && !toolCalls?.length && !reasoning) continue;
      out.push({
        role: "assistant",
        content: m.content,
        toolCalls,
        reasoning,
      });
      continue;
    }
    out.push({
      role: m.role,
      content: m.content,
      images: m.images,
    });
  }
  return out;
}

/**
 * Cap what we re-send each turn. Long sessions (and old image dataUrls)
 * made every request enormous — the dominant cost in time-to-first-token.
 * Never orphans a tool result: if the cut lands on one, pull in the
 * assistant turn that issued it. Images ride along only on the newest
 * turns; dataUrls are huge and the model only needs recent visuals.
 */
export function trimWireHistory(
  msgs: WireMessage[],
  budget = 12000,
): { messages: WireMessage[]; memory: string } {
  const sizeOf = (m: WireMessage) =>
    (m.content?.length ?? 0) +
    (m.images?.reduce((n, i) => n + i.dataUrl.length, 0) ?? 0) +
    48;

  const stripOldImages = (list: WireMessage[]) =>
    list.map((m, i) =>
      i < list.length - 3 && m.images?.length ? { ...m, images: undefined } : m,
    );

  if (msgs.length <= 6) {
    return { messages: stripOldImages(msgs), memory: "" };
  }

  let total = 0;
  let start = msgs.length;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const size = sizeOf(msgs[i]);
    if (total + size > budget && msgs.length - i >= 4) break;
    total += size;
    start = i;
  }
  // Keep the assistant turn that issued any retained tool result.
  while (start > 0 && msgs[start].role === "tool") start--;

  const dropped = msgs.slice(0, start);
  return {
    messages: stripOldImages(msgs.slice(start)),
    memory: buildMemoryNote(dropped),
  };
}

/**
 * Extractive memory of what the trim dropped: the original ask plus the
 * last reply, so a long session keeps its task line without re-sending
 * every old message.
 */
function buildMemoryNote(dropped: WireMessage[]): string {
  if (!dropped.length) return "";
  const firstUser = dropped.find((m) => m.role === "user")?.content?.trim();
  const lastReply = [...dropped]
    .reverse()
    .find((m) => m.role === "assistant")
    ?.content?.trim();
  const lines = [
    `（为控制上下文长度，更早的 ${dropped.length} 条对话已省略，以下是要点记忆：）`,
  ];
  if (firstUser) lines.push(`用户最初的要求：${firstUser.slice(0, 400)}`);
  if (lastReply) lines.push(`AI 此前的最后回复：${lastReply.slice(0, 400)}`);
  return lines.join("\n");
}

/* ===================== HTTP via Rust proxy ===================== */

interface HttpResult {
  status: number;
  body: string;
}

/**
 * Stream a chat completion over the IPC Channel — one callback per complete
 * SSE line, as chunks arrive — token-by-token display instead of one shot.
 */
async function httpStream(
  url: string,
  headers: Record<string, string>,
  payload: unknown,
  onLine: (line: string) => void,
): Promise<void> {
  const { invoke, Channel } = await import("@tauri-apps/api/core");
  // Rust batches complete lines into chunks — split them back apart here.
  const channel = new Channel<string>((chunk) => {
    for (const line of chunk.split("\n")) onLine(line);
  });
  await invoke("ai_stream_chat", {
    url,
    headers,
    body: JSON.stringify(payload),
    onChunk: channel,
  });
}

async function httpGet(
  url: string,
  headers: Record<string, string>,
): Promise<HttpResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<HttpResult>("http_request", {
    url,
    method: "GET",
    headers,
    body: "",
    timeoutSec: 30,
  });
}

/* ===================== OpenAI-compatible ===================== */

/** Exported for unit tests — the OpenAI-compatible request body mapping. */
export function toOpenAiMessages(msgs: WireMessage[]): unknown[] {
  return msgs.map((m) => {
    if (m.role === "tool") {
      return {
        role: "tool",
        tool_call_id: m.toolCallId ?? "",
        content: m.content,
      };
    }
    if (m.role === "assistant") {
      const base: Record<string, unknown> = {
        role: "assistant",
        content: m.content || null,
      };
      // Round-trip the previous turn's reasoning — providers that stream
      // reasoning_content accept it back and it keeps thinking-only
      // assistant turns valid.
      if (m.reasoning) base.reasoning_content = m.reasoning;
      if (m.toolCalls?.length) {
        base.tool_calls = m.toolCalls.map((t) => ({
          id: t.id,
          type: "function",
          function: {
            name: t.name,
            arguments: JSON.stringify(t.args),
          },
        }));
      }
      return base;
    }
    // user / system
    if (m.images?.length) {
      return {
        role: m.role,
        content: [
          { type: "text", text: m.content },
          ...m.images.map((img) => ({
            type: "image_url",
            image_url: { url: img.dataUrl },
          })),
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
}

async function chatOpenAi(
  profile: ModelProfile,
  msgs: WireMessage[],
  tools: ToolSchema[],
  handlers: StreamHandlers,
): Promise<void> {
  const url = `${profile.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const payload: Record<string, unknown> = {
    model: activeModelOf(profile),
    temperature: profile.temperature,
    max_tokens: profile.maxTokens,
    messages: toOpenAiMessages(msgs),
    stream: true,
  };
  if (tools.length) {
    payload.tools = tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
    payload.tool_choice = "auto";
  }

  const parser = createOpenAiStream(handlers);
  await httpStream(
    url,
    {
      "Content-Type": "application/json",
      Authorization: `Bearer ${profile.apiKey}`,
    },
    payload,
    (line) => parser.push(line),
  );
  parser.finish();
}

/**
 * Incremental OpenAI SSE parser — feed one line at a time as the transport
 * streams them, then call finish(). A plain JSON body (gateways without SSE)
 * is replayed through the same non-streaming fallback as before.
 */
export function createOpenAiStream(handlers: StreamHandlers): {
  push: (line: string) => void;
  finish: () => void;
} {
  let full = "";
  let raw = "";
  let sawSse = false;
  const toolAcc = new Map<number, { id: string; name: string; args: string }>();
  return {
    push(rawLine: string) {
      raw += rawLine;
      const l = rawLine.trim();
      if (!l.startsWith("data:")) return;
      sawSse = true;
      const data = l.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const json = JSON.parse(data) as {
          choices?: {
            delta?: {
              content?: string;
              reasoning_content?: string;
              reasoning?: string;
              tool_calls?: {
                index?: number;
                id?: string;
                function?: { name?: string; arguments?: string };
              }[];
            };
          }[];
        };
        const delta = json.choices?.[0]?.delta;
        const think = delta?.reasoning_content ?? delta?.reasoning;
        if (think) handlers.onThinking?.(think);
        if (delta?.content) {
          full += delta.content;
          handlers.onTextDelta(delta.content);
        }
        for (const tc of delta?.tool_calls ?? []) {
          const idx = tc.index ?? 0;
          const cur = toolAcc.get(idx) ?? { id: "", name: "", args: "" };
          if (tc.id) cur.id = tc.id;
          if (tc.function?.name) cur.name += tc.function.name;
          if (tc.function?.arguments) cur.args += tc.function.arguments;
          toolAcc.set(idx, cur);
        }
      } catch {
        /* keep-alives */
      }
    },
    finish() {
      if (!sawSse) {
        try {
          const parsed = JSON.parse(raw.trim()) as {
            choices?: {
              message?: {
                content?: string | null;
                reasoning_content?: string | null;
                tool_calls?: {
                  id: string;
                  function: { name: string; arguments: string };
                }[];
              };
            }[];
          };
          const msg = parsed.choices?.[0]?.message;
          const content = msg?.content ?? "";
          if (msg?.reasoning_content) handlers.onThinking?.(msg.reasoning_content);
          const toolCalls = (msg?.tool_calls ?? []).map((t) => ({
            id: t.id,
            name: t.function.name,
            args: safeJson(t.function.arguments),
          }));
          if (content) handlers.onTextDelta(content);
          handlers.onDone({ content, toolCalls });
        } catch {
          handlers.onError(raw.slice(0, 300));
        }
        return;
      }
      const toolCalls = [...toolAcc.values()].map((t) => ({
        id: t.id || `call_${Math.random().toString(36).slice(2)}`,
        name: t.name,
        args: safeJson(t.args),
      }));
      handlers.onDone({ content: full, toolCalls });
    },
  };
}

/* ===================== Anthropic ===================== */

function toAnthropicMessages(msgs: WireMessage[]): unknown[] {
  const out: unknown[] = [];
  for (const m of msgs) {
    if (m.role === "system") continue; // handled separately
    if (m.role === "tool") {
      out.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: m.toolCallId ?? "",
            content: m.content,
          },
        ],
      });
      continue;
    }
    if (m.role === "assistant") {
      const blocks: unknown[] = [];
      if (m.content) blocks.push({ type: "text", text: m.content });
      for (const t of m.toolCalls ?? []) {
        blocks.push({
          type: "tool_use",
          id: t.id,
          name: t.name,
          input: t.args,
        });
      }
      out.push({ role: "assistant", content: blocks.length ? blocks : "" });
      continue;
    }
    // user
    const blocks: unknown[] = [{ type: "text", text: m.content || " " }];
    for (const img of m.images ?? []) {
      const b64 = img.dataUrl.split(",")[1] ?? "";
      blocks.push({
        type: "image",
        source: {
          type: "base64",
          media_type: img.mimeType || "image/png",
          data: b64,
        },
      });
    }
    out.push({ role: "user", content: blocks });
  }
  return out;
}

async function chatAnthropic(
  profile: ModelProfile,
  msgs: WireMessage[],
  tools: ToolSchema[],
  handlers: StreamHandlers,
): Promise<void> {
  const url = `${profile.baseUrl.replace(/\/$/, "")}/v1/messages`;
  const system = msgs
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const payload: Record<string, unknown> = {
    model: activeModelOf(profile),
    max_tokens: profile.maxTokens,
    temperature: profile.temperature,
    messages: toAnthropicMessages(msgs),
    stream: true,
  };
  if (system) payload.system = system;
  if (tools.length) {
    payload.tools = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters,
    }));
  }

  const parser = createAnthropicStream(handlers);
  await httpStream(
    url,
    {
      "Content-Type": "application/json",
      "x-api-key": profile.apiKey,
      "anthropic-version": "2023-06-01",
    },
    payload,
    (line) => parser.push(line),
  );
  parser.finish();
}

/**
 * Incremental Anthropic SSE parser — same contract as createOpenAiStream.
 */
export function createAnthropicStream(handlers: StreamHandlers): {
  push: (line: string) => void;
  finish: () => void;
} {
  let full = "";
  let raw = "";
  let sawSse = false;
  const toolAcc = new Map<number, { id: string; name: string; args: string }>();
  return {
    push(rawLine: string) {
      raw += rawLine;
      const l = rawLine.trim();
      if (!l.startsWith("data:")) return;
      sawSse = true;
      const data = l.slice(5).trim();
      try {
        const json = JSON.parse(data) as {
          type?: string;
          index?: number;
          delta?: {
            type?: string;
            text?: string;
            thinking?: string;
            partial_json?: string;
          };
          content_block?: { type?: string; id?: string; name?: string };
        };
        if (json.type === "content_block_delta") {
          if (json.delta?.type === "text_delta" && json.delta.text) {
            full += json.delta.text;
            handlers.onTextDelta(json.delta.text);
          } else if (json.delta?.type === "thinking_delta" && json.delta.thinking) {
            handlers.onThinking?.(json.delta.thinking);
          } else if (json.delta?.type === "input_json_delta") {
            const idx = json.index ?? 0;
            const cur = toolAcc.get(idx) ?? { id: "", name: "", args: "" };
            cur.args += json.delta.partial_json ?? "";
            toolAcc.set(idx, cur);
          }
        } else if (json.type === "content_block_start") {
          if (json.content_block?.type === "tool_use") {
            const idx = json.index ?? 0;
            toolAcc.set(idx, {
              id: json.content_block.id ?? `call_${idx}`,
              name: json.content_block.name ?? "",
              args: "",
            });
          }
        }
      } catch {
        /* keep-alives */
      }
    },
    finish() {
      if (!sawSse) {
        try {
          const parsed = JSON.parse(raw.trim()) as {
            content?: {
              type: string;
              text?: string;
              thinking?: string;
              id?: string;
              name?: string;
              input?: unknown;
            }[];
          };
          const think = (parsed.content ?? [])
            .filter((b) => b.type === "thinking")
            .map((b) => b.thinking ?? "")
            .join("");
          if (think) handlers.onThinking?.(think);
          const content = (parsed.content ?? [])
            .filter((b) => b.type === "text")
            .map((b) => b.text ?? "")
            .join("");
          const toolCalls = (parsed.content ?? [])
            .filter((b) => b.type === "tool_use")
            .map((b) => ({
              id: b.id ?? `call_${Math.random().toString(36).slice(2)}`,
              name: b.name ?? "",
              args: (b.input ?? {}) as Record<string, unknown>,
            }));
          if (content) handlers.onTextDelta(content);
          handlers.onDone({ content, toolCalls });
        } catch {
          handlers.onError(raw.slice(0, 300));
        }
        return;
      }
      const toolCalls = [...toolAcc.values()].map((t) => ({
        id: t.id || `call_${Math.random().toString(36).slice(2)}`,
        name: t.name,
        args: safeJson(t.args),
      }));
      handlers.onDone({ content: full, toolCalls });
    },
  };
}

function safeJson(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { _raw: raw };
  }
}

/* ===================== Public API ===================== */

export async function chatWithProfile(
  profile: ModelProfile,
  messages: WireMessage[],
  tools: ToolSchema[],
  handlers: StreamHandlers,
): Promise<void> {
  if (!profile.apiKey) {
    handlers.onError("未配置 API Key");
    return;
  }
  try {
    if (profile.protocol === "anthropic") {
      await chatAnthropic(profile, messages, tools, handlers);
    } else {
      await chatOpenAi(profile, messages, tools, handlers);
    }
  } catch (e) {
    handlers.onError(String(e));
  }
}

/** Minimal call used by the Settings "测试连接" button. */
export async function testProfile(profile: ModelProfile): Promise<string> {
  let result = "";
  let err = "";
  await chatWithProfile(
    profile,
    [{ role: "user", content: "请只回复两个字：正常" }],
    [],
    {
      onTextDelta: (d) => {
        result += d;
      },
      onDone: (r) => {
        result = r.content || result;
      },
      onError: (e) => {
        err = e;
      },
    },
  );
  if (err) throw new Error(err);
  return result.trim() || "(无回复)";
}

/**
 * List model ids from the provider endpoint (`GET /models`).
 * Used by Settings to auto-fill the model list under a config.
 */
export async function listModels(profile: ModelProfile): Promise<string[]> {
  const base = profile.baseUrl.replace(/\/$/, "");
  const headers: Record<string, string> =
    profile.protocol === "anthropic"
      ? {
          "x-api-key": profile.apiKey,
          "anthropic-version": "2023-06-01",
        }
      : { Authorization: `Bearer ${profile.apiKey}` };
  const url =
    profile.protocol === "anthropic"
      ? "https://api.anthropic.com/v1/models"
      : `${base}/models`;
  const res = await httpGet(url, headers);
  if (res.status >= 400) {
    throw new Error(`HTTP ${res.status}: ${res.body.slice(0, 120)}`);
  }
  const parsed = JSON.parse(res.body) as {
    data?: { id?: string }[];
  };
  return (parsed.data ?? [])
    .map((d) => d.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
}

export function protocolLabel(p: LlmProtocol): string {
  return p === "anthropic" ? "Anthropic" : "OpenAI 兼容";
}
