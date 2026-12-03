import { Node, mergeAttributes, type NodeViewRenderer } from "@tiptap/core";

export interface MathInlineOptions {
  HTMLAttributes: Record<string, unknown>;
}

function decodeAttr(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** $...$ inline LaTeX. */
export const MathInline = Node.create<MathInlineOptions>({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,

  addOptions() {
    return { HTMLAttributes: {} };
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: { write: (s: string) => void }, node: { attrs: { content?: string } }) {
          state.write(`$${(node.attrs.content ?? "").trim()}$`);
        },
      },
    };
  },

  addAttributes() {
    return {
      content: {
        default: "",
        parseHTML: (el) => decodeAttr(el.getAttribute("data-content") ?? ""),
        renderHTML: (attrs) => ({
          "data-content": encodeURIComponent(attrs.content ?? ""),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="math-inline"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-type": "math-inline",
        class: "math-inline",
      }),
      node.attrs.content as string,
    ];
  },

  addNodeView(): NodeViewRenderer {
    return ({ node }) => {
      const dom = document.createElement("span");
      dom.className = "math-inline";
      dom.setAttribute("data-type", "math-inline");
      const tex = (node.attrs.content as string) || "";
      const katex = (window as unknown as { katex?: typeof import("katex") })
        .katex;
      if (katex) {
        try {
          katex.render(tex, dom, {
            displayMode: false,
            throwOnError: false,
          });
        } catch {
          dom.textContent = tex;
        }
      } else {
        dom.textContent = tex;
      }
      return { dom };
    };
  },
});
