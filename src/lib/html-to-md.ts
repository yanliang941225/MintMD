import TurndownService from "turndown";
import { t } from "../i18n";

/** Convert a fragment of HTML (from a clipped webpage region) into Markdown. */
export function htmlToMarkdown(html: string): string {
  const td = new TurndownService({
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    emDelimiter: "*",
  });

  // Keep common note structures readable
  td.addRule("fencedCode", {
    filter: (node: { nodeName: string; firstChild?: { nodeName?: string } | null }) =>
      node.nodeName === "PRE",
    replacement: (_content: string, node: unknown) => {
      const el = node as HTMLElement;
      const codeEl = el.querySelector("code");
      const cls = codeEl?.className ?? "";
      const langMatch = /language-([\w-]+)/.exec(cls);
      const lang = langMatch ? langMatch[1] : "";
      const text = (codeEl?.textContent ?? el.textContent ?? "").replace(
        /\n+$/,
        "",
      );
      return `\n\`\`\`${lang}\n${text}\n\`\`\`\n\n`;
    },
  });

  td.addRule("imagesKeepSrc", {
    filter: "img",
    replacement: (_content: string, node: unknown) => {
      const el = node as HTMLImageElement;
      const alt = el.alt || "image";
      const src = el.getAttribute("src") || "";
      return src ? `![${alt}](${src})` : "";
    },
  });

  const raw = td.turndown(html);
  return raw
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+\n/g, "\n")
    // turndown pads list markers with three spaces; collapse to one
    .replace(/^([-*+]) {2,}/gm, "$1 ")
    .replace(/^(\d+\.) {2,}/gm, "$1 ")
    .trim();
}

/** Build the final note snippet with attribution. */
export function clipToNote(opts: {
  title: string;
  url: string;
  markdown: string;
  includeTitle?: boolean;
  includeSource?: boolean;
}): string {
  const parts: string[] = [];
  if (opts.includeTitle !== false && opts.title) {
    parts.push(`## ${opts.title.trim()}`);
    parts.push("");
  }
  parts.push(opts.markdown.trim());
  if (opts.includeSource !== false && opts.url) {
    parts.push("");
    parts.push(`> ${t("clip.source", { url: opts.url })}`);
  }
  return parts.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

/**
 * Pick the best block-level elements from a document for note clipping.
 * Exposed for the selection UI — returns stable ids and display snippets.
 */
export interface ClipBlock {
  id: string;
  tag: string;
  text: string;
  html: string;
}

export function collectBlocks(doc: Document): ClipBlock[] {
  const selector =
    "h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,figure,table,img,ul,ol";
  const seen = new Set<Element>();
  const blocks: ClipBlock[] = [];
  const nodes = doc.querySelectorAll(selector);
  nodes.forEach((el, i) => {
    // skip nodes nested inside an already-collected block (e.g. li inside ul)
    for (const parent of seen) {
      if (parent.contains(el)) return;
    }
    if (el.tagName === "UL" || el.tagName === "OL") seen.add(el);
    if (el.tagName === "FIGURE") seen.add(el);
    const text = (el.textContent || "").trim();
    if (!text && el.tagName !== "IMG") return;
    blocks.push({
      id: `blk-${i}`,
      tag: el.tagName.toLowerCase(),
      text: text.slice(0, 160),
      html: (el as HTMLElement).outerHTML,
    });
    seen.add(el);
  });
  return blocks;
}
