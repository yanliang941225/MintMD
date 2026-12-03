import { describe, expect, it } from "vitest";
import { insertBlock, prefixLines, wrapSelection } from "../source-commands";

describe("source commands", () => {
  it("wraps a selection", () => {
    const patch = wrapSelection({ value: "say hello", start: 4, end: 9 }, "**", "**");
    expect(patch.value).toBe("say **hello**");
  });

  it("inserts a placeholder when nothing is selected", () => {
    const patch = wrapSelection({ value: "ab", start: 1, end: 1 }, "[", "](url)", "text");
    expect(patch.value).toBe("a[text](url)b");
    expect(patch.selectionStart).toBe(2);
    expect(patch.selectionEnd).toBe(6);
  });

  it("prefixes a line and toggles the heading off again", () => {
    const on = prefixLines({ value: "title\nnext", start: 0, end: 5 }, "# ");
    expect(on.value).toBe("# title\nnext");
    // caret inside the first line only → toggle off
    const off = prefixLines({ value: on.value, start: 2, end: 7 }, "# ");
    expect(off.value).toBe("title\nnext");
  });

  it("replaces an existing heading level", () => {
    const patch = prefixLines({ value: "## deep", start: 0, end: 7 }, "# ");
    expect(patch.value).toBe("# deep");
  });

  it("toggles multi-line prefixes as a unit", () => {
    const on = prefixLines({ value: "a\nb", start: 0, end: 3 }, "- ");
    expect(on.value).toBe("- a\n- b");
    const off = prefixLines({ value: on.value, start: 0, end: 6 }, "- ");
    expect(off.value).toBe("a\nb");
  });

  it("inserts a block with surrounding blank lines", () => {
    const patch = insertBlock({ value: "para", start: 4, end: 4 }, "```\ncode\n```");
    expect(patch.value).toBe("para\n\n```\ncode\n```");
  });
});
