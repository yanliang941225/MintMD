import { describe, expect, it } from "vitest";
import { postprocessMarkdown, preprocessMarkdown } from "../markdown-io";

describe("markdown-io math round-trip", () => {
  it("wraps block math in a parseable placeholder", () => {
    const md = "前文\n\n$$\nE = mc^2\n$$\n\n后文";
    const prepared = preprocessMarkdown(md);
    expect(prepared).toContain('data-type="math-block"');
    expect(prepared).not.toContain("$$");
  });

  it("wraps inline math in a parseable placeholder", () => {
    const prepared = preprocessMarkdown("质量 $E = mc^2$ 很重要");
    expect(prepared).toContain('data-type="math-inline"');
  });

  it("restores math fences after serialization", () => {
    const md = "$$\n\\int_0^1 x^2 dx\n$$";
    const prepared = preprocessMarkdown(md);
    // Simulate serializer emitting the HTML tag back
    const restored = postprocessMarkdown(prepared);
    expect(restored).toContain("$$");
    expect(restored).toContain("\\int_0^1 x^2 dx");
  });
});
