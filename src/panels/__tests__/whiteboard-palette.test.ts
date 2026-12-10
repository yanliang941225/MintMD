import { describe, expect, it } from "vitest";
import {
  estimateTextWidth,
  classBoxCustom,
  erEntity,
  refitTextFontSize,
} from "../whiteboard-palette";

describe("estimateTextWidth (CJK-aware)", () => {
  it("gives CJK text much more width than latin of the same length", () => {
    const cjk = estimateTextWidth("用例名", 15);
    const latin = estimateTextWidth("abc", 15);
    expect(cjk).toBeGreaterThan(latin);
    // 3 CJK glyphs ≈ 45px + padding
    expect(cjk).toBeGreaterThanOrEqual(50);
  });

  it("never returns less than a floor", () => {
    expect(estimateTextWidth("", 15)).toBeGreaterThanOrEqual(28);
    expect(estimateTextWidth("a", 10)).toBeGreaterThanOrEqual(28);
  });

  it("handles mixed content", () => {
    const mixed = estimateTextWidth("类 ClassName", 15);
    expect(mixed).toBeGreaterThan(estimateTextWidth("ClassName", 15));
  });
});

describe("shape builders", () => {
  it("class box texts fit inside their boxes", () => {
    const els = classBoxCustom(0, 0, "订单服务", ["+ id: int", "+ 名称: 字符串"], ["+ 创建(): void"]);
    const outer = els[0];
    for (const el of els) {
      if (el.type !== "text") continue;
      // every text must fit horizontally within the outer rect
      expect(el.x + el.width).toBeLessThanOrEqual(outer.x + outer.width + 2);
    }
    expect(outer.customData?.type).toBe("uml-class");
    expect(outer.customData?.spec?.name).toBe("订单服务");
  });

  it("er entity keeps label text within bounds", () => {
    const els = erEntity(0, 0);
    const outer = els[0];
    for (const el of els) {
      if (el.type !== "text") continue;
      expect(el.x + el.width).toBeLessThanOrEqual(outer.x + outer.width + 2);
    }
  });
});

describe("refitTextFontSize", () => {
  const textEl = (over: Record<string, unknown> = {}) => ({
    id: "t1",
    type: "text",
    x: 100,
    y: 100,
    width: 80,
    height: 23,
    fontSize: 20,
    lineHeight: 1.25,
    text: "位置验证",
    originalText: "位置验证",
    containerId: null,
    ...over,
  });

  it("grows a standalone text box with the font size (no more clipping)", () => {
    const els = [textEl()];
    refitTextFontSize(els, new Set(["t1"]), 40);
    expect(els[0].fontSize).toBe(40);
    expect(els[0].width).toBeGreaterThan(80);
    expect(els[0].height).toBeCloseTo(40 * 1.25);
    // box must fit the content: 4 CJK glyphs at 40px + padding
    expect(els[0].width).toBeGreaterThanOrEqual(4 * 40 * 1.02);
  });

  it("leaves unselected elements untouched", () => {
    const other = textEl({ id: "t2", width: 50 });
    const els = [textEl(), other];
    refitTextFontSize(els, new Set(["t1"]), 40);
    expect(other.fontSize).toBe(20);
    expect(other.width).toBe(50);
  });

  it("grows bound text height and its container, then re-centers", () => {
    const container = {
      id: "c1",
      type: "rectangle",
      x: 0,
      y: 0,
      width: 120,
      height: 40,
    };
    const bound = textEl({
      id: "t1",
      containerId: "c1",
      width: 110,
      height: 23,
      text: "很长很长很长很长的标签内容",
      originalText: "很长很长很长很长的标签内容",
    });
    const els = [container, bound];
    refitTextFontSize(els, new Set(["t1"]), 36);
    expect(bound.height).toBeGreaterThan(23);
    expect(container.height).toBeGreaterThanOrEqual(Number(bound.height) + 10);
    // re-centered inside the container
    expect(bound.x).toBeCloseTo(container.x + (container.width - bound.width) / 2);
    expect(bound.y).toBeCloseTo(container.y + (container.height - bound.height) / 2);
  });

  it("shrinking a standalone box keeps at least one line", () => {
    const els = [textEl({ text: "a\nb\nc", originalText: "a\nb\nc", height: 60 })];
    refitTextFontSize(els, new Set(["t1"]), 12);
    expect(els[0].height).toBeCloseTo(3 * 12 * 1.25);
  });
});
