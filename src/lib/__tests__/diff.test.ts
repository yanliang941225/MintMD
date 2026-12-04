import { describe, expect, it } from "vitest";
import { applyHunkChoices, diffLines, toHunks } from "../diff";

describe("line diff", () => {
  it("finds a simple replacement", () => {
    const ops = diffLines("a\nb\nc", "a\nB\nc");
    expect(ops).toEqual([
      { type: "equal", lines: ["a"] },
      { type: "del", lines: ["b"] },
      { type: "ins", lines: ["B"] },
      { type: "equal", lines: ["c"] },
    ]);
  });

  it("detects pure insert and delete", () => {
    expect(diffLines("a\nc", "a\nb\nc")).toEqual([
      { type: "equal", lines: ["a"] },
      { type: "ins", lines: ["b"] },
      { type: "equal", lines: ["c"] },
    ]);
    expect(diffLines("a\nb\nc", "a\nc")).toEqual([
      { type: "equal", lines: ["a"] },
      { type: "del", lines: ["b"] },
      { type: "equal", lines: ["c"] },
    ]);
  });

  it("groups change blocks into hunks", () => {
    const ops = diffLines("a\nb\nc\nd\ne", "a\nB\nc\nD\ne");
    const hunks = toHunks(ops);
    expect(hunks).toHaveLength(2);
    expect(hunks[0].oldLines).toEqual(["b"]);
    expect(hunks[0].newLines).toEqual(["B"]);
    expect(hunks[0].oldStart).toBe(2);
    expect(hunks[1].oldLines).toEqual(["d"]);
    expect(hunks[1].newLines).toEqual(["D"]);
    expect(hunks[1].oldStart).toBe(4);
  });

  it("applies per-hunk choices", () => {
    const left = "a\nb\nc\nd\ne";
    const right = "a\nB\nc\nD\ne";
    const ops = diffLines(left, right);
    // take history for hunk 0, keep current for hunk 1
    expect(applyHunkChoices(ops, { 0: "old", 1: "new" })).toBe("a\nb\nc\nD\ne");
    expect(applyHunkChoices(ops, { 0: "new", 1: "old" })).toBe("a\nB\nc\nd\ne");
    expect(applyHunkChoices(ops, {})).toBe(right);
    expect(applyHunkChoices(ops, { 0: "old", 1: "old" })).toBe(left);
  });

  it("round-trips identical documents", () => {
    const text = "x\ny\nz";
    const ops = diffLines(text, text);
    expect(ops.every((o) => o.type === "equal")).toBe(true);
    expect(applyHunkChoices(ops, {})).toBe(text);
  });
});
