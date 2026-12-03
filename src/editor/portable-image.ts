import Image from "@tiptap/extension-image";
import type { Editor } from "@tiptap/core";
import { t } from "../i18n";

/** Open-image-editor requests emitted by the node view. */
export interface ImageEditRequest {
  src: string;
  ref: string | null;
  /** Document position of the image node at request time. */
  pos: number;
}

type Listener = (req: ImageEditRequest) => void;
const listeners = new Set<Listener>();

export function onImageEditRequest(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitImageEditRequest(req: ImageEditRequest): void {
  listeners.forEach((fn) => fn(req));
}

/**
 * Image node that keeps two sources:
 * - `src`  — what the webview renders (asset URL / data URL / http)
 * - `ref`  — what Markdown stores (portable relative path)
 *
 * Markdown serialization prefers `ref` so documents remain portable when
 * the `.md` file travels together with its `.assets` folder.
 * Hover reveals a 「编辑」 chip that opens the image editor.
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

  addNodeView() {
    return ({ node, getPos }: {
      node: { attrs: { src?: string; ref?: string; alt?: string } };
      editor?: Editor;
      getPos: () => number | undefined;
    }) => {
      const wrap = document.createElement("span");
      wrap.className = "img-node";

      const img = document.createElement("img");
      img.src = (node.attrs.src as string) || "";
      img.alt = (node.attrs.alt as string) || "";
      img.draggable = true;
      wrap.appendChild(img);

      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "img-edit-chip";
      chip.textContent = t("common.edit");
      chip.title = t("imgEditor.chipTitle");
      chip.contentEditable = "false";
      chip.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      chip.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const pos = getPos();
        emitImageEditRequest({
          src: img.src,
          ref: (node.attrs.ref as string) ?? null,
          pos: typeof pos === "number" ? pos : -1,
        });
      });
      wrap.appendChild(chip);

      return {
        dom: wrap,
        update: (updated: { attrs: { src?: string; ref?: string; alt?: string } }) => {
          if (updated.attrs.src !== img.src) img.src = updated.attrs.src || "";
          if (updated.attrs.alt !== img.alt) img.alt = updated.attrs.alt || "";
          return true;
        },
        ignoreMutation: () => true,
        stopEvent: (event: Event) => {
          return event.target === chip || chip.contains(event.target as Node);
        },
      };
    };
  },
});
