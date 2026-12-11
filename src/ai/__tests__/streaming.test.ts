import { describe, expect, it } from "vitest";
import {
  chatToWire,
  createOpenAiStream,
  createAnthropicStream,
  toOpenAiMessages,
  trimWireHistory,
} from "../providers";
import type { StreamHandlers, WireMessage } from "../providers";
import type { ChatMessage } from "../../types";

function collectors() {
  const text: string[] = [];
  const thinking: string[] = [];
  let done: { content: string; toolCalls: { id: string; name: string; args: Record<string, unknown> }[] } | null = null;
  let error: string | null = null;
  const handlers: StreamHandlers = {
    onTextDelta: (d) => text.push(d),
    onThinking: (d) => thinking.push(d),
    onDone: (r) => {
      done = r;
    },
    onError: (e) => {
      error = e;
    },
  };
  return {
    handlers,
    text,
    thinking,
    get done() {
      return done;
    },
    get error() {
      return error;
    },
  };
}

describe("createOpenAiStream", () => {
  it("emits each SSE delta as it arrives and finishes with the full text", () => {
    const c = collectors();
    const p = createOpenAiStream(c.handlers);
    p.push('data: {"choices":[{"delta":{"content":"你"}}]}\n');
    p.push('data: {"choices":[{"delta":{"content":"好"}}]}\n');
    p.push("data: [DONE]\n");
    p.finish();
    expect(c.text).toEqual(["你", "好"]);
    expect(c.done?.content).toBe("你好");
    expect(c.error).toBeNull();
  });

  it("accumulates tool calls across deltas", () => {
    const c = collectors();
    const p = createOpenAiStream(c.handlers);
    p.push(
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"edit_document","arguments":""}}]}}]}\n',
    );
    p.push(
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"operation\\":\\"append\\"}"}}]}}]}\n',
    );
    p.push("data: [DONE]\n");
    p.finish();
    expect(c.done?.toolCalls).toEqual([
      { id: "call_1", name: "edit_document", args: { operation: "append" } },
    ]);
  });

  it("forwards reasoning_content as thinking deltas before the answer", () => {
    const c = collectors();
    const p = createOpenAiStream(c.handlers);
    p.push('data: {"choices":[{"delta":{"reasoning_content":"先想"}}]}\n');
    p.push('data: {"choices":[{"delta":{"reasoning_content":"一下"}}]}\n');
    p.push('data: {"choices":[{"delta":{"content":"答"}}]}\n');
    p.push("data: [DONE]\n");
    p.finish();
    expect(c.thinking).toEqual(["先想", "一下"]);
    expect(c.text).toEqual(["答"]);
    expect(c.done?.content).toBe("答");
  });

  it("falls back to the non-streaming JSON body", () => {
    const c = collectors();
    const p = createOpenAiStream(c.handlers);
    p.push(
      '{"choices":[{"message":{"content":"整段回复","reasoning_content":"推理","tool_calls":[]}}]}',
    );
    p.finish();
    expect(c.thinking).toEqual(["推理"]);
    expect(c.text).toEqual(["整段回复"]);
    expect(c.done?.content).toBe("整段回复");
  });

  it("reports a malformed non-SSE body instead of throwing", () => {
    const c = collectors();
    const p = createOpenAiStream(c.handlers);
    p.push("not json at all");
    p.finish();
    expect(c.error).toContain("not json");
    expect(c.done).toBeNull();
  });
});

describe("createAnthropicStream", () => {
  it("emits text deltas and finishes", () => {
    const c = collectors();
    const p = createAnthropicStream(c.handlers);
    p.push('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"流"}}\n');
    p.push('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"式"}}\n');
    p.finish();
    expect(c.text).toEqual(["流", "式"]);
    expect(c.done?.content).toBe("流式");
  });

  it("forwards thinking_delta as thinking deltas", () => {
    const c = collectors();
    const p = createAnthropicStream(c.handlers);
    p.push('data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"先"}}\n');
    p.push('data: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"推理"}}\n');
    p.push('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"答案"}}\n');
    p.finish();
    expect(c.thinking).toEqual(["先", "推理"]);
    expect(c.text).toEqual(["答案"]);
  });

  it("collects tool_use blocks from content_block_start + input deltas", () => {
    const c = collectors();
    const p = createAnthropicStream(c.handlers);
    p.push(
      'data: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_1","name":"edit_document"}}\n',
    );
    p.push(
      'data: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"a\\":"}}\n',
    );
    p.push(
      'data: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"1}"}}\n',
    );
    p.finish();
    expect(c.done?.toolCalls).toEqual([
      { id: "toolu_1", name: "edit_document", args: { a: 1 } },
    ]);
  });

  it("falls back to the non-streaming JSON body", () => {
    const c = collectors();
    const p = createAnthropicStream(c.handlers);
    p.push('{"content":[{"type":"thinking","thinking":"想好了"},{"type":"text","text":"整段回复"}]}');
    p.finish();
    expect(c.thinking).toEqual(["想好了"]);
    expect(c.done?.content).toBe("整段回复");
  });
});


describe("trimWireHistory", () => {
  const msg = (role: string, content: string, extra: Record<string, unknown> = {}) => ({
    role,
    content,
    ...extra,
  }) as never;

  it("keeps short histories intact with no memory note", () => {
    const msgs = [msg("user", "你好"), msg("assistant", "你好！")];
    const { messages, memory } = trimWireHistory(msgs);
    expect(messages).toHaveLength(2);
    expect(memory).toBe("");
  });

  it("caps long histories to the budget with a minimum tail", () => {
    const msgs = Array.from({ length: 60 }, (_, i) =>
      msg(i % 2 ? "assistant" : "user", `消息 ${i}：`.padEnd(800, "字")),
    );
    const { messages, memory } = trimWireHistory(msgs, 4000);
    expect(messages.length).toBeLessThan(60);
    expect(messages.length).toBeGreaterThanOrEqual(4);
    // newest message survives
    expect(messages[messages.length - 1].content).toContain("消息 59");
    // dropped context is remembered in the note
    expect(memory).toContain("要点记忆");
    expect(memory).toContain("消息 0");
  });

  it("never orphans a tool result from its assistant turn", () => {
    const msgs = [
      msg("user", "改一下"),
      msg("assistant", "好的", { toolCalls: [{ id: "c1", name: "edit_document", args: {} }] }),
      msg("tool", "x".repeat(5000), { toolCallId: "c1" }),
      msg("assistant", "改完了"),
      msg("user", "继续"),
      msg("assistant", "好"),
      msg("user", "再来"),
      msg("assistant", "好"),
      msg("user", "最后一句"),
      msg("assistant", "收到"),
    ];
    const { messages: kept } = trimWireHistory(msgs, 500);
    expect(kept[0].role).not.toBe("tool");
    // the retained tool result always keeps its issuing assistant
    const firstTool = kept.findIndex((m) => m.role === "tool");
    if (firstTool >= 0) {
      expect(kept[firstTool - 1].role).toBe("assistant");
      expect(kept[firstTool - 1].toolCalls?.length).toBe(1);
    }
  });

  it("drops old image payloads but keeps recent ones", () => {
    const img = (n: number) => ({
      role: "user",
      content: `图 ${n}`,
      images: [{ dataUrl: "data:image/png;base64," + "A".repeat(500), mimeType: "image/png", name: `${n}.png` }],
    }) as never;
    const msgs = [img(1), img(2), img(3), img(4), img(5), img(6), img(7), img(8)];
    const { messages: kept } = trimWireHistory(msgs);
    expect(kept[kept.length - 1].images?.length).toBe(1);
    expect(kept[0].images).toBeUndefined();
  });
});

describe("chatToWire", () => {
  const asst = (over: Partial<ChatMessage> = {}): ChatMessage => ({
    id: "a1",
    role: "assistant",
    content: "",
    ...over,
  });

  it("drops hollow assistants that would 400 the provider", () => {
    // cancelled turn / denied-only tools — no content, no wire tool_calls
    const msgs: ChatMessage[] = [
      { id: "u1", role: "user", content: "改一下" },
      asst({
        toolCalls: [
          { id: "t1", name: "run_command", args: {}, status: "denied" },
        ],
      }),
      { id: "u2", role: "user", content: "继续" },
    ];
    const wire = chatToWire(msgs);
    expect(wire.map((m) => m.role)).toEqual(["user", "user"]);
  });

  it("keeps thinking-only assistants as reasoning", () => {
    const wire = chatToWire([
      { id: "u1", role: "user", content: "问一个" },
      asst({ thinking: "先想一想" }),
    ]);
    expect(wire).toHaveLength(2);
    expect(wire[1].role).toBe("assistant");
    expect(wire[1].reasoning).toBe("先想一想");
    expect(wire[1].content).toBe("");
  });

  it("keeps tool-only assistants with their done tool calls", () => {
    const wire = chatToWire([
      asst({
        toolCalls: [
          { id: "t1", name: "edit_document", args: {}, status: "done" },
        ],
      }),
    ]);
    expect(wire).toHaveLength(1);
    expect(wire[0].toolCalls).toHaveLength(1);
  });
});

describe("toOpenAiMessages", () => {
  it("round-trips reasoning as reasoning_content", () => {
    const wire: WireMessage[] = [
      { role: "assistant", content: "", reasoning: "思考过程" },
    ];
    const [msg] = toOpenAiMessages(wire) as Record<string, unknown>[];
    expect(msg.content).toBeNull();
    expect(msg.reasoning_content).toBe("思考过程");
  });

  it("keeps tool_calls with null content", () => {
    const wire: WireMessage[] = [
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "t1", name: "edit_document", args: { a: 1 } }],
      },
    ];
    const [msg] = toOpenAiMessages(wire) as Record<string, unknown>[];
    expect(msg.content).toBeNull();
    expect(Array.isArray(msg.tool_calls)).toBe(true);
    expect(msg.reasoning_content).toBeUndefined();
  });
});

describe("selection-flow poisoned session", () => {
  it("repairs the exact sequence: system note, prior turn, hollow assistant, new selection ask", () => {
    // Repro: select text → type a modification note → send. The previous
    // turn left an empty assistant placeholder (thinking-only / stopped /
    // errored), so messages[2] was assistant-with-nothing and the provider
    // answered "assistant must provide content, reasoning_content or
    // tool_calls" for every later send.
    const msgs: ChatMessage[] = [
      { id: "s1", role: "system", content: "已切换文档 → 未命名.md" },
      { id: "u1", role: "user", content: "上一段的修改" },
      { id: "a1", role: "assistant", content: "", toolCalls: [], thinking: "" },
      {
        id: "u2",
        role: "user",
        content: "扩充一下\n\n【选区内容】\n机箱外观仅支持基础结构设计…",
      },
    ];
    const body = toOpenAiMessages(chatToWire(msgs)) as Record<string, unknown>[];
    expect(body).toHaveLength(3);
    expect(body.map((m) => m.role)).toEqual(["system", "user", "user"]);
    for (const m of body) {
      if (m.role !== "assistant") continue;
      expect(m.content || m.reasoning_content || m.tool_calls).toBeTruthy();
    }
  });

  it("keeps a thinking-only prior turn valid via reasoning_content", () => {
    const msgs: ChatMessage[] = [
      { id: "u1", role: "user", content: "改写" },
      { id: "a1", role: "assistant", content: "", thinking: "先分析选区…" },
      { id: "u2", role: "user", content: "继续" },
    ];
    const body = toOpenAiMessages(chatToWire(msgs)) as Record<string, unknown>[];
    expect(body).toHaveLength(3);
    expect(body[1].role).toBe("assistant");
    expect(body[1].reasoning_content).toBe("先分析选区…");
  });
});
