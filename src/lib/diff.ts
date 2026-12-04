/**
 * Line-based document diff for history comparison.
 * Produces ops (equal / del / ins), groups them into hunks, and can
 * rebuild a document from per-hunk choices ("take history" / "keep current").
 */

export type DiffOpType = "equal" | "del" | "ins";

export interface DiffOp {
  type: DiffOpType;
  lines: string[];
}

/** One change block: the history side vs the current side. */
export interface DiffHunk {
  id: number;
  /** History-only lines (left / old). */
  oldLines: string[];
  /** Current-only lines (right / new). */
  newLines: string[];
  /** 1-based line number in the history document where this starts. */
  oldStart: number;
  /** 1-based line number in the current document where this starts. */
  newStart: number;
}

const LCS_CAP = 2500;

function splitLines(text: string): string[] {
  return text.split("\n");
}

/** LCS-based line diff with common prefix/suffix trimming. */
export function diffLines(aText: string, bText: string): DiffOp[] {
  const a = splitLines(aText);
  const b = splitLines(bText);
  const ops: DiffOp[] = [];

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  if (start > 0) ops.push({ type: "equal", lines: a.slice(0, start) });

  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  if (midA.length || midB.length) {
    if (midA.length > LCS_CAP || midB.length > LCS_CAP) {
      // Too large for DP — fall back to a whole-block replace.
      if (midA.length) ops.push({ type: "del", lines: midA });
      if (midB.length) ops.push({ type: "ins", lines: midB });
    } else {
      ops.push(...lcsDiff(midA, midB));
    }
  }

  if (endA < a.length) ops.push({ type: "equal", lines: a.slice(endA) });
  return mergeOps(ops);
}

function lcsDiff(a: string[], b: string[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  // dp[i][j] = LCS length of a[i:], b[j:]
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pushLine(ops, "equal", a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pushLine(ops, "del", a[i]);
      i++;
    } else {
      pushLine(ops, "ins", b[j]);
      j++;
    }
  }
  while (i < n) pushLine(ops, "del", a[i++]);
  while (j < m) pushLine(ops, "ins", b[j++]);
  return ops;
}

function pushLine(ops: DiffOp[], type: DiffOpType, line: string) {
  const last = ops[ops.length - 1];
  if (last && last.type === type) last.lines.push(line);
  else ops.push({ type, lines: [line] });
}

function mergeOps(ops: DiffOp[]): DiffOp[] {
  const out: DiffOp[] = [];
  for (const op of ops) {
    if (!op.lines.length) continue;
    const last = out[out.length - 1];
    if (last && last.type === op.type) last.lines.push(...op.lines);
    else out.push({ ...op, lines: [...op.lines] });
  }
  return out;
}

/** Group consecutive del/ins into change hunks (equal runs stay inline). */
export function toHunks(ops: DiffOp[]): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let oldLine = 1;
  let newLine = 1;
  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op.type === "equal") {
      oldLine += op.lines.length;
      newLine += op.lines.length;
      i++;
      continue;
    }
    const oldLines: string[] = [];
    const newLines: string[] = [];
    const oldStart = oldLine;
    const newStart = newLine;
    while (i < ops.length && ops[i].type !== "equal") {
      if (ops[i].type === "del") {
        oldLines.push(...ops[i].lines);
        oldLine += ops[i].lines.length;
      } else {
        newLines.push(...ops[i].lines);
        newLine += ops[i].lines.length;
      }
      i++;
    }
    hunks.push({ id: hunks.length, oldLines, newLines, oldStart, newStart });
  }
  return hunks;
}

/**
 * Rebuild the document from the current side, replacing each hunk with
 * the chosen side. `choice[hunkId] === "old"` takes the history lines.
 */
export function applyHunkChoices(
  ops: DiffOp[],
  choices: Record<number, "old" | "new">,
): string {
  const out: string[] = [];
  let i = 0;
  let hunkId = -1;
  while (i < ops.length) {
    const op = ops[i];
    if (op.type === "equal") {
      out.push(...op.lines);
      i++;
      continue;
    }
    hunkId++;
    const oldLines: string[] = [];
    const newLines: string[] = [];
    while (i < ops.length && ops[i].type !== "equal") {
      if (ops[i].type === "del") oldLines.push(...ops[i].lines);
      else newLines.push(...ops[i].lines);
      i++;
    }
    out.push(...(choices[hunkId] === "old" ? oldLines : newLines));
  }
  return out.join("\n");
}

export function splitDocument(text: string): string[] {
  return splitLines(text);
}
