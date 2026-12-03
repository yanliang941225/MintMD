import { Node, mergeAttributes, type NodeViewRenderer } from "@tiptap/core";

export interface MathBlockOptions {
  HTMLAttributes: Record<string, unknown>;
}

function decodeAttr(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** $$ ... $$ block-level LaTeX. Rendered as KaTeX at display time. */
export const MathBlock = Node.create<MathBlockOptions>({
  name: "mathBlock",
  group: "block",
  atom: true,
  code: true,

  addOptions() {
    return { HTMLAttributes: {} };
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: { write: (s: string) => void }, node: { attrs: { content?: string } }) {
          const tex = (node.attrs.content ?? "").trim();
          state.write(`\n$$\n${tex}\n$$\n`);
        },
      },
    };
  },

  addAttributes() {
    return {
      content: {
        default: "",
        parseHTML: (element) =>
          decodeAttr(element.getAttribute("data-content") ?? ""),
        renderHTML: (attributes) => ({
          "data-content": encodeURIComponent(attributes.content ?? ""),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="math-block"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-type": "math-block",
        class: "math-block",
      }),
      ["div", { class: "math-block-source" }, node.attrs.content || ""],
    ];
  },

  addNodeView(): NodeViewRenderer {
    return ({ node, view, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.className = "math-block";
      dom.setAttribute("data-type", "math-block");

      const display = document.createElement("div");
      display.className = "math-block-render";
      const source = document.createElement("textarea");
      source.className = "math-block-edit";
      source.value = (node.attrs.content as string) || "";
      source.rows = 2;
      source.placeholder = "LaTeX，例如：E = mc^2";

      const render = (tex: string) => {
        display.innerHTML = "";
        if (!tex.trim()) {
          display.textContent = "";
          return;
        }
        const katex = (window as unknown as { katex?: typeof import("katex") })
          .katex;
        try {
          if (katex) {
            katex.render(tex, display, {
              displayMode: true,
              throwOnError: false,
            });
          } else {
            display.textContent = tex;
          }
        } catch {
          display.textContent = tex;
        }
      };

      source.addEventListener("input", () => {
        const pos = getPos();
        if (typeof pos === "number") {
          view.dispatch(
            view.state.tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              content: source.value,
            }),
          );
        }
        render(source.value);
      });
      source.addEventListener("blur", () => {
        source.style.display = "none";
        display.style.display = "";
      });
      display.addEventListener("click", () => {
        if (editor.isEditable) {
          source.style.display = "";
          display.style.display = "none";
          source.focus();
        }
      });

      render((node.attrs.content as string) || "");
      dom.append(display, source);

      return {
        dom,
        update: (updated) => {
          const next = (updated.attrs.content as string) || "";
          if (next !== source.value) {
            source.value = next;
            render(next);
          }
          return true;
        },
      };
    };
  },
});
