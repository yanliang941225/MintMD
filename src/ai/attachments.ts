import type { ChatAttachment } from "../types";

const TEXT_MIME_PREFIXES = ["text/"];
const TEXT_MIME_EXACT = new Set([
  "application/json",
  "application/xml",
  "application/javascript",
  "application/toml",
  "application/yaml",
  "application/x-yaml",
]);
const TEXT_EXT = new Set([
  "md",
  "markdown",
  "txt",
  "csv",
  "tsv",
  "json",
  "yml",
  "yaml",
  "xml",
  "html",
  "css",
  "js",
  "jsx",
  "ts",
  "tsx",
  "rs",
  "py",
  "go",
  "java",
  "kt",
  "c",
  "h",
  "cpp",
  "hpp",
  "sh",
  "sql",
  "toml",
  "ini",
  "conf",
  "log",
]);

/** Max bytes of a text file we inline into the prompt. */
const MAX_INLINE_CHARS = 20_000;

function uid(): string {
  return Math.random().toString(36).slice(2, 11);
}

export function classifyFile(file: File): ChatAttachment["kind"] {
  if (file.type.startsWith("image/")) return "image";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (
    TEXT_MIME_PREFIXES.some((p) => file.type.startsWith(p)) ||
    TEXT_MIME_EXACT.has(file.type) ||
    TEXT_EXT.has(ext)
  ) {
    return "text";
  }
  return "other";
}

/** Convert a dropped/picked File into a ChatAttachment. */
export async function fileToAttachment(file: File): Promise<ChatAttachment> {
  const kind = classifyFile(file);
  const id = uid();

  if (kind === "image") {
    const dataUrl = await readAsDataURL(file);
    return {
      id,
      name: file.name,
      mimeType: file.type || "image/png",
      size: file.size,
      dataUrl,
      kind,
    };
  }

  if (kind === "text") {
    const text = await file.text();
    const truncated =
      text.length > MAX_INLINE_CHARS
        ? `${text.slice(0, MAX_INLINE_CHARS)}\n…（截断，共 ${text.length} 字）`
        : text;
    // tiny preview thumbnail (first 200 chars as data URL is useless) — keep empty
    return {
      id,
      name: file.name,
      mimeType: file.type || "text/plain",
      size: file.size,
      dataUrl: "",
      kind,
      textContent: truncated,
    };
  }

  // other binaries: keep metadata only (name/size/type)
  return {
    id,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    dataUrl: "",
    kind,
  };
}

export async function filesToAttachments(
  files: File[] | FileList,
): Promise<ChatAttachment[]> {
  const list = Array.from(files);
  const out: ChatAttachment[] = [];
  for (const f of list) {
    out.push(await fileToAttachment(f));
  }
  return out;
}

function readAsDataURL(file: File): Promise<string> {
  // FileReader is unavailable in some non-DOM test environments
  if (typeof FileReader === "undefined") {
    return Promise.resolve(
      `data:${file.type || "application/octet-stream"};base64,`,
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Render attachments as text blocks for the model prompt. */
export function attachmentsToPromptText(attachments: ChatAttachment[]): string {
  const parts: string[] = [];
  for (const a of attachments) {
    if (a.kind === "image") {
      parts.push(`[图片附件：${a.name}，${formatSize(a.size)}，已作为图像输入]`);
    } else if (a.kind === "text") {
      const lang = guessLang(a.name);
      parts.push(
        `文件：${a.name}（${formatSize(a.size)}）\n\`\`\`${lang}\n${a.textContent ?? ""}\n\`\`\``,
      );
    } else {
      parts.push(
        `[文件附件：${a.name}，类型 ${a.mimeType}，${formatSize(a.size)} — 二进制内容未内联]`,
      );
    }
  }
  return parts.join("\n\n");
}

function guessLang(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    md: "markdown",
    markdown: "markdown",
    json: "json",
    yml: "yaml",
    yaml: "yaml",
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    jsx: "jsx",
    py: "python",
    rs: "rust",
    go: "go",
    sh: "bash",
    sql: "sql",
    html: "html",
    css: "css",
  };
  return map[ext] ?? ext;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
