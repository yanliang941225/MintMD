import { describe, expect, it } from "vitest";
import { estimateTextWidth, classBoxCustom, erEntity } from "../whiteboard-palette";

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
