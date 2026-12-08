import { describe, expect, it } from "vitest";
import { createOpenAiStream, createAnthropicStream } from "../providers";
import type { StreamHandlers } from "../providers";

function collectors() {
  const text: string[] = [];
  let done: { content: string; toolCalls: { id: string; name: string; args: Record<string, unknown> }[] } | null = null;
  let error: string | null = null;
  const handlers: StreamHandlers = {
    onTextDelta: (d) => text.push(d),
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

  it("falls back to the non-streaming JSON body", () => {
    const c = collectors();
    const p = createOpenAiStream(c.handlers);
    p.push(
      '{"choices":[{"message":{"content":"整段回复","tool_calls":[]}}]}',
    );
    p.finish();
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
    p.push('{"content":[{"type":"text","text":"整段回复"}]}');
    p.finish();
    expect(c.done?.content).toBe("整段回复");
  });
});
