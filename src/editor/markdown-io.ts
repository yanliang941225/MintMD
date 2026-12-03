/**
 * Markdown <-> editor content helpers.
 * tiptap-markdown handles the CommonMark/GFM core; this module pre/post
 * processes extension syntax (math) so it survives round-trips.
 */

const MATH_BLOCK_RE = /\$\$([\s\S]+?)\$\$/g;
const MATH_INLINE_RE = /(?<!\$)\$([^$\n]+?)\$(?!\$)/g;

/** Convert markdown source into HTML-ish placeholders that tiptap-markdown
 *  and custom node parseHTML rules understand. */
export function preprocessMarkdown(md: string): string {
  return md
    .replace(MATH_BLOCK_RE, (_m, tex: string) => {
      const escaped = encodeURIComponent(tex.trim());
      return `<div data-type="math-block" data-content="${escaped}"></div>`;
    })
    .replace(MATH_INLINE_RE, (_m, tex: string) => {
      const escaped = encodeURIComponent(tex.trim());
      return `<span data-type="math-inline" data-content="${escaped}"></span>`;
    });
}

/** After serialization, restore `$...$` / `$$...$$` from placeholders. */
export function postprocessMarkdown(md: string): string {
  return md
    .replace(/<div data-type="math-block" data-content="([^"]*)"[^>]*>\s*<\/div>/g, (_m, enc: string) => {
      try {
        return `$$\n${decodeURIComponent(enc)}\n$$`;
      } catch {
        return `$$${enc}$$`;
      }
    })
    .replace(/<span data-type="math-inline" data-content="([^"]*)"[^>]*>\s*<\/span>/g, (_m, enc: string) => {
      try {
        return `$${decodeURIComponent(enc)}$`;
      } catch {
        return `$${enc}$`;
      }
    });
}

/** Decode `data-content` attributes that preprocessMarkdown encoded. */
export function decodeMathAttrs(html: string): string {
  return html.replace(
    /data-content="([^"]*)"/g,
    (_m, enc: string) => {
      try {
        return `data-content="${decodeURIComponent(enc)}"`;
      } catch {
        return `data-content="${enc}"`;
      }
    },
  );
}
