import type { DocumentImporter, ImportResult } from "./types";
import { htmlToMarkdown } from "../html-to-md";

/**
 * DOCX → HTML (mammoth, keeps headings/lists/tables/emphasis) → Markdown
 * (turndown). Structure survives the hop better than any raw-XML parser.
 */
export const docxImporter: DocumentImporter = {
  id: "docx",
  labelKey: "import.docx",
  extensions: ["docx", "doc"],
  mimes: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
  ],
  async convert(bytes: ArrayBuffer, filename: string): Promise<ImportResult> {
    const warnings: string[] = [];
    let mammothMod: any;
    try {
      mammothMod = await import("mammoth/mammoth.browser.js");
    } catch {
      mammothMod = await import("mammoth");
    }
    const mammoth = mammothMod.default ?? mammothMod;

    const result = await mammoth.convertToHtml(
      { arrayBuffer: bytes },
      {
        styleMap: [
          "p[style-name='Title'] => h1:fresh",
          "p[style-name='Heading 1'] => h1:fresh",
          "p[style-name='Heading 2'] => h2:fresh",
          "p[style-name='Heading 3'] => h3:fresh",
          "p[style-name='Heading 4'] => h4:fresh",
        ],
        convertImage: mammoth.images.imgElement(async (image: {
          read: () => Promise<Uint8Array>;
          contentType: string;
        }) => {
          // keep small images as data URLs so the note stays self-contained
          try {
            const raw = await image.read();
            const b64 = btoa(
              Array.from(raw)
                .map((b: number) => String.fromCharCode(b))
                .join(""),
            );
            return { src: `data:${image.contentType};base64,${b64}` };
          } catch {
            warnings.push("部分图片未能内嵌，已跳过");
            return { src: "" };
          }
        }),
      },
    );

    const messages = (result?.messages ?? []) as { message?: string }[];
    if (messages.length) {
      warnings.push(...messages.slice(0, 3).map((m) => m.message ?? "").filter(Boolean));
    }

    let html = String(result?.value ?? "");
    // strip empty image tags produced by skipped images
    html = html.replace(/<img[^>]*src=""[^>]*>/g, "");

    const markdown = htmlToMarkdown(html);
    return {
      markdown,
      title: filename.replace(/\.docx?$/i, "") || "Word 导入",
      warnings,
    };
  },
};
