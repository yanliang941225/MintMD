import MarkdownIt from "markdown-it";
import katex from "katex";

/**
 * Render the assistant's plain Markdown into safe HTML for the chat panel.
 *
 * The editor itself has its own Markdown pipeline; this helper only powers
 * the read-only AI answer bubble. Math (`$...$`, `$$...$$`) is rendered with
 * KaTeX through markdown-it inline/block rules, so the resulting HTML is not
 * re-escaped. Raw HTML in the source is escaped (`html: false`).
 */

// markdown-it v15 ships ESM only; the import binding may arrive either as the
// class itself or under `.default`, depending on bundler/test interop.
const Md: typeof MarkdownIt =
  (MarkdownIt as unknown as { default?: typeof MarkdownIt }).default ??
  MarkdownIt;

const md = new Md({
  html: false,
  linkify: true,
  breaks: true,
});

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderTex(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode: display,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return `<span class="math-error">${escapeHtml(tex)}</span>`;
  }
}

// --- inline math: $...$ ----------------------------------------------------
md.inline.ruler.push("math_inline", (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 0x24) return false; // '$'
  const m = /^\$([^$\n]+?)\$/.exec(state.src.slice(state.pos));
  if (!m) return false;
  if (!silent) {
    const token = state.push("math_inline", "math", 0);
    token.content = m[1];
    token.markup = "$";
  }
  state.pos += m[0].length;
  return true;
});

md.renderer.rules.math_inline = (tokens, idx) =>
  renderTex(tokens[idx].content ?? "", false);

// --- block math: $$...$$ ----------------------------------------------------
md.block.ruler.before("paragraph", "math_block", (state, startLine, endLine, silent) => {
  const openPos = state.bMarks[startLine] + state.tShift[startLine];
  if (state.src.slice(openPos, openPos + 2) !== "$$") return false;

  let closing = -1;
  for (let line = startLine + 1; line < endLine; line++) {
    const p = state.bMarks[line] + state.tShift[line];
    if (state.src.slice(p, p + 2) === "$$") {
      closing = line;
      break;
    }
  }
  if (closing === -1) return false;
  if (silent) return true;

  const openEnd = openPos + 2;
  const closeStart = state.bMarks[closing] + state.tShift[closing];
  const tex = state.src.slice(openEnd, closeStart).trim();

  const token = state.push("math_block", "math", 0);
  token.block = true;
  token.content = tex;
  token.map = [startLine, closing + 1];

  state.line = closing + 1;
  return true;
});

md.renderer.rules.math_block = (tokens, idx) => {
  const block = renderTex(tokens[idx].content ?? "", true);
  return `<div class="ai-math-block">${block}</div>`;
};

/**
 * Convert assistant Markdown to an HTML string safe for `dangerouslySetInnerHTML`.
 * Raw HTML in the source is escaped (`html: false`); only our own tags survive.
 */
export function renderAiMarkdown(source: string): string {
  if (!source) return "";
  return md.render(source);
}

/** Short, human-friendly summary of a tool call's arguments for the card. */
export function summarizeToolArgs(
  name: string,
  args: Record<string, unknown>,
): { title: string; detail: string } | null {
  const str = (v: unknown) => (v == null ? "" : String(v));
  switch (name) {
    case "run_command":
      return { title: str(args.command), detail: str(args.purpose) };
    case "edit_diagram":
      return {
        title: `${str(args.language) || "图形"} · ${str(args.mode) || "insert"}`,
        detail: str(args.note),
      };
    case "edit_document":
      return { title: str(args.operation), detail: str(args.content) };
    case "read_file":
    case "write_file":
    case "list_files":
      return { title: str(args.path ?? args.dir), detail: "" };
    default:
      return null;
  }
}
