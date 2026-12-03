import { describe, expect, it } from "vitest";
import { normalizeRect } from "../image-edit";

describe("image-edit geometry", () => {
  it("normalizes negative width/height", () => {
    const r = normalizeRect({ x: 10, y: 10, w: -40, h: -20 });
    expect(r).toEqual({ x: -30, y: -10, w: 40, h: 20 });
  });

  it("keeps positive rects and rounds", () => {
    const r = normalizeRect({ x: 1.4, y: 2.6, w: 30.2, h: 40.8 });
    expect(r).toEqual({ x: 1, y: 3, w: 30, h: 41 });
  });

  it("handles zero-size drag", () => {
    expect(normalizeRect({ x: 5, y: 5, w: 0, h: 0 })).toEqual({
      x: 5,
      y: 5,
      w: 0,
      h: 0,
    });
  });
});
