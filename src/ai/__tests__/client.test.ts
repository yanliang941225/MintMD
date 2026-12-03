import { describe, expect, it, vi } from "vitest";
import { parseCompletionBody } from "../client";

function collect() {
  const deltas: string[] = [];
  let done = "";
  let err = "";
  const handlers = {
    onDelta: (d: string) => deltas.push(d),
    onDone: (f: string) => {
      done = f;
    },
    onError: (e: string) => {
      err = e;
    },
  };
  return { handlers, deltas, getDone: () => done, getErr: () => err };
}

describe("parseCompletionBody", () => {
  it("parses a JSON completion even when content contains 'data:'", () => {
    const c = collect();
    const body = JSON.stringify({
      choices: [{ message: { content: 'the key is "data:abc" in JSON' } }],
    });
    parseCompletionBody(body, c.handlers);
    expect(c.getDone()).toBe('the key is "data:abc" in JSON');
    expect(c.deltas.join("")).toBe('the key is "data:abc" in JSON');
    expect(c.getErr()).toBe("");
  });

  it("parses SSE data lines", () => {
    const c = collect();
    const body = [
      'data: {"choices":[{"delta":{"content":"Hel"}}]}',
      'data: {"choices":[{"delta":{"content":"lo"}}]}',
      "data: [DONE]",
    ].join("\n");
    parseCompletionBody(body, c.handlers);
    expect(c.getDone()).toBe("Hello");
    expect(c.deltas).toEqual(["Hel", "lo"]);
  });

  it("reports an error for unparseable non-SSE bodies", () => {
    const c = collect();
    parseCompletionBody("not json at all", c.handlers);
    expect(c.getDone()).toBe("");
    expect(c.getErr()).toContain("not json at all");
  });
});

// silence unused import warning if vi unused
void vi;
