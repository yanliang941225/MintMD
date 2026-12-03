import type { ExportFormat } from "../types";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function markdownToHtmlDocument(md: string, title: string): string {
  // Lightweight client-side rendering for export. Uses marked-like regex
  // pipeline sufficient for typical documents; rich nodes (math) are kept
  // as escaped code unless already HTML.
  const body = mdToHtml(md);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css" />
<style>
  body { max-width: 820px; margin: 40px auto; padding: 0 24px; font: 17px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; color:#1c1917; }
  pre { background:#f5f5f4; padding:14px 16px; border-radius:12px; overflow:auto; }
  code { font-family: ui-monospace,SFMono-Regular,Menlo,monospace; font-size:0.9em; }
  table { border-collapse:collapse; width:100%; } th,td { border:1px solid #e7e5e4; padding:8px 12px; }
  blockquote { border-left:3px solid #10b981; margin-left:0; padding-left:1em; color:#78716c; }
  img { max-width:100%; }
</style>
</head>
<body>
${body}
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.js"><\/script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/contrib/auto-render.min.js"><\/script>
<script>
  document.addEventListener("DOMContentLoaded", function () {
    if (window.renderMathInElement) {
      renderMathInElement(document.body, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    }
  });
<\/script>
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mdToHtml(md: string): string {
  // Prefer marked if available; else fall back to a minimal converter.
  let marked: null | ((s: string) => string) = null;
  // Synchronous minimal converter
  const lines = md.split("\n");
  const out: string[] = [];
  let inCode = false;
  let codeLang = "";
  let codeBuf: string[] = [];
  let inList: "ul" | "ol" | null = null;
  let inTable = false;

  const closeList = () => {
    if (inList) {
      out.push(inList === "ul" ? "</ul>" : "</ol>");
      inList = null;
    }
  };

  for (const raw of lines) {
    const line = raw;
    if (line.startsWith("```")) {
      if (!inCode) {
        closeList();
        inCode = true;
        codeLang = line.slice(3).trim();
        codeBuf = [];
      } else {
        out.push(
          `<pre><code class="language-${escapeHtml(codeLang)}">${escapeHtml(codeBuf.join("\n"))}</code></pre>`,
        );
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    if (/^\|/.test(line) && /\|/.test(line.slice(1))) {
      if (!inTable) {
        closeList();
        out.push("<table>");
        inTable = true;
        const cells = line.split("|").slice(1, -1).map((c) => c.trim());
        out.push(
          `<tr>${cells.map((c) => `<th>${inline(c)}</th>`).join("")}</tr>`,
        );
      } else if (/^\|[\s:-]+\|/.test(line)) {
        // separator
      } else {
        const cells = line.split("|").slice(1, -1).map((c) => c.trim());
        out.push(
          `<tr>${cells.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`,
        );
      }
      continue;
    } else if (inTable) {
      out.push("</table>");
      inTable = false;
    }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      closeList();
      out.push("<hr />");
      continue;
    }
    const bq = line.match(/^>\s?(.*)$/);
    if (bq) {
      closeList();
      out.push(`<blockquote>${inline(bq[1])}</blockquote>`);
      continue;
    }
    const li = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (li) {
      const kind = /\d/.test(li[2]) ? "ol" : "ul";
      if (inList !== kind) {
        closeList();
        out.push(kind === "ul" ? "<ul>" : "<ol>");
        inList = kind;
      }
      out.push(`<li>${inline(li[3])}</li>`);
      continue;
    }
    if (!line.trim()) {
      closeList();
      continue;
    }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  if (inCode) {
    out.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
  }
  closeList();
  if (inTable) out.push("</table>");
  void marked;
  return out.join("\n");
}

function inline(s: string): string {
  let t = escapeHtml(s);
  // Images MUST be replaced before links, or `![alt](src)` becomes a bogus <a>.
  t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2" />');
  t = t.replace(/`([^`]+)`/g, (_m, c: string) => `<code>${c}</code>`);
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  t = t.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  t = t.replace(/==([^=]+)==/g, "<mark>$1</mark>");
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return t;
}

async function saveViaTauri(
  path: string,
  contents: string | Uint8Array,
): Promise<void> {
  const { writeFile, writeTextFile } = await import("@tauri-apps/plugin-fs");
  if (typeof contents === "string") {
    await writeTextFile(path, contents);
  } else {
    await writeFile(path, contents);
  }
}

async function promptSave(
  defaultName: string,
  filters: { name: string; extensions: string[] }[],
): Promise<string | null> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const path = await save({ defaultPath: defaultName, filters, title: "导出" });
  return typeof path === "string" ? path : null;
}

export async function exportDocument(
  format: ExportFormat,
  markdown: string,
  baseName: string,
): Promise<void> {
  switch (format) {
    case "md": {
      const blob = new Blob([markdown], { type: "text/markdown" });
      downloadBlob(blob, `${baseName}.md`);
      return;
    }
    case "html": {
      const html = markdownToHtmlDocument(markdown, baseName);
      if (await tryTauriSave(html, `${baseName}.html`, "text/html", [{ name: "HTML", extensions: ["html"] }])) return;
      downloadBlob(new Blob([html], { type: "text/html" }), `${baseName}.html`);
      return;
    }
    case "pdf": {
      // Use the browser print pipeline — most reliable cross-platform path.
      const html = markdownToHtmlDocument(markdown, baseName);
      const w = window.open("", "_blank", "width=900,height=1200");
      if (!w) {
        throw new Error("无法打开打印窗口，请允许弹出窗口");
      }
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 400);
      return;
    }
    case "docx": {
      // HTML → Word-compatible HTML with .doc extension is the pragmatic
      // zero-dependency path; Word and WPS open it as a document.
      const html = markdownToHtmlDocument(markdown, baseName).replace(
        "<!doctype html>",
        '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>' +
          escapeHtml(baseName) +
          "</title></head><body>",
      );
      const wordHtml = html
        .replace(/<\/html>\s*$/, "</body></html>")
        .replace(/<!doctype html>\s*/i, "");
      const blob = new Blob(["﻿", wordHtml], {
        type: "application/msword",
      });
      if (
        await tryTauriSave(
          "\uFEFF" + wordHtml,
          `${baseName}.doc`,
          "application/msword",
          [{ name: "Word", extensions: ["doc", "docx"] }],
        )
      ) {
        return;
      }
      downloadBlob(blob, `${baseName}.doc`);
      return;
    }
  }
}

async function tryTauriSave(
  contents: string,
  defaultName: string,
  _mime: string,
  filters: { name: string; extensions: string[] }[],
): Promise<boolean> {
  try {
    const { isTauri } = await import("../lib/tauri");
    if (!isTauri()) return false;
    const path = await promptSave(defaultName, filters);
    if (!path) return true; // user cancelled
    await saveViaTauri(path, contents);
    return true;
  } catch {
    return false;
  }
}
