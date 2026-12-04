import type { DocumentImporter, ImportResult } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface TextItem {
  str: string;
  transform: number[];
  fontName?: string;
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

interface Line {
  y: number;
  size: number;
  bold: boolean;
  text: string;
}

/**
 * Reconstruct Markdown structure from PDF.js text items:
 * - font size vs. body median → heading level
 * - bullet / numbering → list items
 * - vertical gap → paragraph break
 * - fontName containing Bold → **bold** runs
 */
export function pdfItemsToMarkdown(items: TextItem[]): string {
  if (!items.length) return "";

  // 1) group items into visual lines by their vertical position
  const raw = items
    .filter((it) => typeof it.str === "string" && it.str.length)
    .map((it) => {
      const size = Math.abs(it.transform?.[3] ?? it.height ?? 12);
      const y = it.transform?.[5] ?? 0;
      const bold = /bold|black|heavy/i.test(it.fontName ?? "");
      return { str: it.str, size, y, bold };
    });

  const lines: Line[] = [];
  for (const r of raw) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - r.y) < Math.max(1, r.size * 0.4)) {
      last.text += (last.text && !last.text.endsWith(" ") && !r.str.startsWith(" ") ? " " : "") + r.str;
      last.size = Math.max(last.size, r.size);
      last.bold = last.bold || r.bold;
    } else {
      lines.push({ y: r.y, size: r.size, bold: r.bold, text: r.str });
    }
  }

  if (!lines.length) return "";

  // 2) body size = 25th-percentile font size → heading thresholds.
  // Median is wrong on short docs (a single big heading skews it upward).
  const sizes = lines.map((l) => l.size).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length * 0.25)] || sizes[0] || 12;

  const isBullet = (t: string) => /^\s*[•·▪◦‣*+-]\s+/.test(t);
  const isNumbered = (t: string) => /^\s*\d{1,3}[.)]\s+/.test(t);

  const out: string[] = [];
  let prevGapLarge = true;
  let inList: "ul" | "ol" | null = null;

  const closeList = () => {
    if (inList) {
      out.push("");
      inList = null;
    }
  };

  // lines are in reading order bottom-up in PDFs (y decreases) — reverse
  const ordered = [...lines].sort((a, b) => b.y - a.y);

  for (let i = 0; i < ordered.length; i++) {
    const line = ordered[i];
    const text = line.text.trim();
    if (!text) {
      closeList();
      prevGapLarge = true;
      continue;
    }

    // paragraph gap: significant y drop vs previous line
    const nextY = i > 0 ? ordered[i - 1].y : line.y;
    const gap = Math.abs(nextY - line.y);
    if (gap > line.size * 1.8 && !prevGapLarge) {
      closeList();
      out.push("");
    }
    prevGapLarge = gap > line.size * 1.8;

    // headings
    const ratio = line.size / median;
    if (ratio >= 1.9) {
      closeList();
      out.push(`# ${text}`);
      continue;
    }
    if (ratio >= 1.55) {
      closeList();
      out.push(`## ${text}`);
      continue;
    }
    if (ratio >= 1.28) {
      closeList();
      out.push(`### ${text}`);
      continue;
    }

    // lists
    if (isBullet(text)) {
      if (inList !== "ul") {
        closeList();
        inList = "ul";
      }
      out.push(`- ${text.replace(/^\s*[•·▪◦‣*+-]\s+/, "")}`);
      continue;
    }
    if (isNumbered(text)) {
      if (inList !== "ol") {
        closeList();
        inList = "ol";
      }
      out.push(text.replace(/^\s*(\d{1,3}[.)])\s+/, "$1 "));
      continue;
    }

    closeList();
    out.push(line.bold ? `**${text}**` : text);
    // blank line between paragraphs
    out.push("");
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const pdfImporter: DocumentImporter = {
  id: "pdf",
  labelKey: "import.pdf",
  extensions: ["pdf"],
  mimes: ["application/pdf"],
  async convert(bytes: ArrayBuffer, filename: string): Promise<ImportResult> {
    const pdfjs: any = await import("pdfjs-dist");
    // Vite worker URL
    try {
      const workerUrl = (
        await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
      ).default;
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    } catch {
      // main-thread fallback
    }

    const doc = await pdfjs.getDocument({ data: bytes }).promise;
    const allItems: TextItem[] = [];
    const warnings: string[] = [];

    for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      for (const item of content.items as TextItem[]) {
        allItems.push(item);
      }
    }

    if (!allItems.length) {
      warnings.push("PDF 未提取到文本层（可能是扫描件，需要 OCR）");
    }

    const markdown = pdfItemsToMarkdown(allItems);
    return {
      markdown,
      title: filename.replace(/\.pdf$/i, "") || "PDF 导入",
      warnings,
    };
  },
};
