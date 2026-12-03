import Image from "@tiptap/extension-image";

/**
 * Image node that keeps two sources:
 * - `src`  — what the webview renders (asset URL / data URL / http)
 * - `ref`  — what Markdown stores (portable relative path)
 *
 * Markdown serialization prefers `ref` so documents stay portable when
 * the `.md` file travels together with its `.assets` folder.
 */
export const PortableImage = Image.extend({
  name: "image",

  addAttributes() {
    return {
      ...this.parent?.(),
      ref: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-ref"),
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.ref ? { "data-ref": attrs.ref } : {},
      },
    };
  },

  addStorage() {
    return {
      markdown: {
        serialize(
          state: { write: (s: string) => void },
          node: { attrs: { alt?: string; ref?: string; src?: string } },
        ) {
          const target = (node.attrs.ref || node.attrs.src || "").trim();
          const alt = (node.attrs.alt || "").replace(/[[\]()]/g, "");
          state.write(`![${alt}](${target})`);
        },
      },
    };
  },
});
