import type { OutlineItem } from "../types";

export interface OutlineNode {
  id: string;
  level: number;
  text: string;
  pos: number;
  children: OutlineNode[];
}

/**
 * Turn a flat list of headings (document order) into a tree by level.
 * A heading becomes a child of the nearest previous heading with a
 * smaller level. Skips headings above `maxLevel`.
 */
export function buildOutlineTree(
  items: OutlineItem[],
  maxLevel = 6,
): OutlineNode[] {
  const roots: OutlineNode[] = [];
  const stack: OutlineNode[] = [];

  for (const item of items) {
    if (item.level > maxLevel) continue;
    const node: OutlineNode = {
      id: item.id,
      level: item.level,
      text: item.text,
      pos: item.pos,
      children: [],
    };
    // pop until parent is strictly shallower
    while (stack.length && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(node);
    else roots.push(node);
    stack.push(node);
  }
  return roots;
}

/** Flatten a tree (depth-first) respecting the collapsed set. */
export function flattenOutline(
  nodes: OutlineNode[],
  collapsed: Set<string>,
): { node: OutlineNode; depth: number; hasChildren: boolean }[] {
  const out: { node: OutlineNode; depth: number; hasChildren: boolean }[] = [];
  const walk = (list: OutlineNode[], depth: number) => {
    for (const n of list) {
      const hasChildren = n.children.length > 0;
      out.push({ node: n, depth, hasChildren });
      if (hasChildren && !collapsed.has(n.id)) {
        walk(n.children, depth + 1);
      }
    }
  };
  walk(nodes, 0);
  return out;
}

/** Ids of every node that has children (for expand-all). */
export function expandableIds(nodes: OutlineNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: OutlineNode[]) => {
    for (const n of list) {
      if (n.children.length) {
        ids.push(n.id);
        walk(n.children);
      }
    }
  };
  walk(nodes);
  return ids;
}


/**
 * Extract an outline from raw Markdown (ATX headings). Used in source /
 * split mode where no ProseMirror doc exists to walk.
 */
export function outlineFromMarkdown(markdown: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const lines = markdown.split("\n");
  let offset = 0;
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence) {
      const m = /^(#{1,6})\s+(.*)$/.exec(line);
      if (m) {
        items.push({
          id: `md-${offset}`,
          level: m[1].length,
          text: m[2].trim(),
          pos: offset,
        });
      }
    }
    offset += line.length + 1;
  }
  return items;
}
