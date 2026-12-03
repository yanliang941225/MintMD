/**
 * Markdown <-> editor content helpers.
 *
 * Parsing: pre-process extension syntax into HTML tags that TipTap
 * `parseHTML` rules understand (markdown-it with `html: true` passes them
 * through). Serialization: custom nodes/marks declare `storage.markdown`
 * serializers so `tiptap-markdown` emits proper Markdown — postprocess below
 * is only a safety net for any leftover placeholders.
 */

const MATH_BLOCK_RE = /\$\$([\s\S]+?)\$\$/g;
const MATH_INLINE_RE = /(?<!\$)\$([^$\n]+?)\$(?!\$)/g;

function encodeTex(tex: string): string {
  return encodeURIComponent(tex.trim());
}

/** Convert markdown source into HTML that tiptap-markdown + parseHTML understand. */
export function preprocessMarkdown(md: string): string {
  return md
    .replace(MATH_BLOCK_RE, (_m, tex: string) => {
      return `<div data-type="math-block" data-content="${encodeTex(tex)}"><div class="math-block-source"></div></div>`;
    })
    .replace(MATH_INLINE_RE, (_m, tex: string) => {
      return `<span data-type="math-inline" data-content="${encodeTex(tex)}"></span>`;
    })
    .replace(/==([^=\n]+)==/g, (_m, t: string) => `<mark>${t}</mark>`);
}

/** Restore `$...$` / `$$...$$` from any HTML the serializer may have left. */
export function postprocessMarkdown(md: string): string {
  return md
    .replace(
      /<div[^>]*data-type="math-block"[^>]*data-content="([^"]*)"[^>]*>[\s\S]*?<\/div>\s*<\/div>/gi,
      (_m, enc: string) => `$$\n${safeDecode(enc)}\n$$`,
    )
    .replace(
      /<div[^>]*data-content="([^"]*)"[^>]*data-type="math-block"[^>]*>[\s\S]*?<\/div>\s*<\/div>/gi,
      (_m, enc: string) => `$$\n${safeDecode(enc)}\n$$`,
    )
    .replace(
      /<span[^>]*data-type="math-inline"[^>]*data-content="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi,
      (_m, enc: string) => `$${safeDecode(enc)}$`,
    )
    .replace(
      /<span[^>]*data-content="([^"]*)"[^>]*data-type="math-inline"[^>]*>[\s\S]*?<\/span>/gi,
      (_m, enc: string) => `$${safeDecode(enc)}$`,
    );
}

function safeDecode(enc: string): string {
  try {
    return decodeURIComponent(enc);
  } catch {
    return enc;
  }
}
