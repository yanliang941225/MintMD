import { describe, expect, it } from "vitest";
import { postprocessMarkdown, preprocessMarkdown } from "../markdown-io";

describe("markdown-io math round-trip", () => {
  it("wraps block math in a parseable placeholder", () => {
    const md = "前文\n\n$$\nE = mc^2\n$$\n\n后文";
    const prepared = preprocessMarkdown(md);
    expect(prepared).toContain('data-type="math-block"');
    expect(prepared).toContain('data-content="E%20%3D%20mc%5E2"');
    expect(prepared).not.toContain("$$");
  });

  it("wraps inline math in a parseable placeholder", () => {
    const prepared = preprocessMarkdown("质量 $E = mc^2$ 很重要");
    expect(prepared).toContain('data-type="math-inline"');
    expect(prepared).toContain("质量 ");
  });

  it("restores block math from HTML the serializer may emit", () => {
    const html =
      '<div data-type="math-block" data-content="E%20%3D%20mc%5E2" class="math-block"><div class="math-block-source">E = mc^2</div></div>';
    const restored = postprocessMarkdown(html);
    expect(restored).toBe("$$\nE = mc^2\n$$");
  });

  it("restores inline math from HTML the serializer may emit", () => {
    const html =
      'x <span data-type="math-inline" data-content="a%2Bb" class="math-inline">a+b</span> y';
    const restored = postprocessMarkdown(html);
    expect(restored).toBe("x $a+b$ y");
  });

  it("round-trips block math through preprocess -> postprocess", () => {
    const md = "$$\n\\int_0^1 x^2 dx\n$$";
    const prepared = preprocessMarkdown(md);
    // simulate serializer echoing the parse placeholder back
    const restored = postprocessMarkdown(prepared + "</div>");
    expect(restored).toContain("$$");
    expect(restored).toContain("\\int_0^1 x^2 dx");
  });

  it("converts ==mark== to <mark> for parsing", () => {
    const prepared = preprocessMarkdown("这是 ==重点== 内容");
    expect(prepared).toContain("<mark>重点</mark>");
  });
});
