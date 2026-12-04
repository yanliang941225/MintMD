import { describe, expect, it } from "vitest";
import {
  buildOutlineTree,
  expandableIds,
  flattenOutline,
} from "../outline-tree";
import type { OutlineItem } from "../../types";

const h = (id: string, level: number, text: string): OutlineItem => ({
  id,
  level,
  text,
  pos: 0,
});

describe("buildOutlineTree", () => {
  it("nests children under the nearest shallower heading", () => {
    const tree = buildOutlineTree([
      h("a", 1, "A"),
      h("b", 2, "B"),
      h("c", 3, "C"),
      h("d", 2, "D"),
      h("e", 1, "E"),
    ]);
    expect(tree.length).toBe(2);
    expect(tree[0].text).toBe("A");
    expect(tree[0].children.map((n) => n.text)).toEqual(["B", "D"]);
    expect(tree[0].children[0].children.map((n) => n.text)).toEqual(["C"]);
    expect(tree[1].text).toBe("E");
    expect(tree[1].children.length).toBe(0);
  });

  it("caps depth by maxLevel", () => {
    const tree = buildOutlineTree(
      [h("a", 1, "A"), h("b", 2, "B"), h("c", 3, "C")],
      2,
    );
    expect(tree[0].children.length).toBe(1);
    expect(tree[0].children[0].children.length).toBe(0);
  });

  it("promotes deep headings without a parent", () => {
    const tree = buildOutlineTree([h("c", 3, "C"), h("d", 4, "D")]);
    expect(tree.length).toBe(1);
    expect(tree[0].text).toBe("C");
    expect(tree[0].children[0].text).toBe("D");
  });
});

describe("flattenOutline", () => {
  const tree = buildOutlineTree([
    h("a", 1, "A"),
    h("b", 2, "B"),
    h("c", 3, "C"),
  ]);

  it("expands by default and hides children when collapsed", () => {
    const all = flattenOutline(tree, new Set());
    expect(all.map((r) => r.node.text)).toEqual(["A", "B", "C"]);
    const collapsed = flattenOutline(tree, new Set(["b"]));
    expect(collapsed.map((r) => r.node.text)).toEqual(["A", "B"]);
  });

  it("reports children presence for twisty rendering", () => {
    const rows = flattenOutline(tree, new Set());
    expect(rows[0].hasChildren).toBe(true);
    expect(rows[1].hasChildren).toBe(true);
    expect(rows[2].hasChildren).toBe(false);
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 2]);
  });

  it("expandableIds lists every parent", () => {
    expect(expandableIds(tree).sort()).toEqual(["a", "b"]);
  });
});
