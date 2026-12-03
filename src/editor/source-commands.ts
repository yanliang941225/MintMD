/** Markdown-syntax helpers that operate on a plain textarea selection.
 *  Used by the toolbar in 源码 / 分栏 modes. */

export interface TextSelection {
  value: string;
  start: number;
  end: number;
}

export interface TextPatch {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function replaceRange(
  value: string,
  start: number,
  end: number,
  insert: string,
): TextPatch {
  return {
    value: value.slice(0, start) + insert + value.slice(end),
    selectionStart: start,
    selectionEnd: start + insert.length,
  };
}

/** Wrap the selection (or insert a placeholder) with before/after markers. */
export function wrapSelection(
  sel: TextSelection,
  before: string,
  after: string,
  placeholder = "",
): TextPatch {
  const selected = sel.value.slice(sel.start, sel.end);
  if (!selected) {
    const insert = before + placeholder + after;
    const patch = replaceRange(sel.value, sel.start, sel.end, insert);
    const innerStart = sel.start + before.length;
    return {
      ...patch,
      selectionStart: innerStart,
      selectionEnd: innerStart + placeholder.length,
    };
  }
  const insert = before + selected + after;
  return {
    ...replaceRange(sel.value, sel.start, sel.end, insert),
    selectionStart: sel.start + before.length,
    selectionEnd: sel.start + before.length + selected.length,
  };
}

/** Prefix every line in the selection with `prefix`.
 *  Toggle: when every affected line already carries the prefix, strip it
 *  from all; otherwise add it to all (predictable across multi-line selections). */
export function prefixLines(sel: TextSelection, prefix: string): TextPatch {
  const value = sel.value;
  const start = value.lastIndexOf("\n", Math.max(0, sel.start - 1)) + 1;
  const lineEnd = value.indexOf("\n", sel.end);
  const end = lineEnd === -1 ? value.length : lineEnd;
  const block = value.slice(start, end);
  const lines = block.split("\n");
  const nonEmpty = lines.filter((l) => l.trim());
  const allPrefixed =
    nonEmpty.length > 0 && nonEmpty.every((l) => l.startsWith(prefix));

  const prefixed = lines
    .map((line) => {
      if (!line.trim()) return line;
      if (allPrefixed && line.startsWith(prefix)) {
        return line.slice(prefix.length);
      }
      if (!allPrefixed) {
        // strip other heading levels before adding a heading prefix
        const heading = /^(#{1,6})\s+/.exec(line);
        if (/^#{1,6}\s$/.test(prefix) && heading) {
          return prefix + line.slice(heading[1].length + 1);
        }
        if (line.startsWith(prefix)) return line;
        return prefix + line;
      }
      return line;
    })
    .join("\n");
  return replaceRange(value, start, end, prefixed);
}

/** Toggle a prefix on the current line(s) — smarter heading/list helper. */
export function toggleLinePrefix(sel: TextSelection, prefix: string): TextPatch {
  return prefixLines(sel, prefix);
}

/** Insert a block of text on its own line(s), keeping a blank line around it. */
export function insertBlock(sel: TextSelection, block: string): TextPatch {
  const before = sel.value.slice(0, sel.start);
  const after = sel.value.slice(sel.end);
  const lead = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
  const tail = after && !after.startsWith("\n\n") ? (after.startsWith("\n") ? "\n" : "\n\n") : "";
  const insert = lead + block + tail;
  const patch = replaceRange(sel.value, sel.start, sel.end, insert);
  return {
    ...patch,
    selectionStart: sel.start + lead.length,
    selectionEnd: sel.start + lead.length + block.length,
  };
}
