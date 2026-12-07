import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import {
  assetLocationFor,
  assetRef,
  makeAssetFileName,
  normalizeExt,
} from "../lib/assets";
import { refToDisplayUrl, toDisplayUrl } from "../lib/image-store";
import { isTauri, writeBinaryFile } from "../lib/tauri";

export interface LocalImageAssetsOptions {
  getDocPath: () => string | null;
  ensureDocPath: () => Promise<string | null>;
  onImageStored: (ref: string, filePath: string) => void;
  onImageError: (message: string) => void;
}

interface InsertableImage {
  /** Markdown portable ref */
  ref: string;
  /** Webview-renderable URL */
  src: string;
}

function imageFilesFromDataTransfer(dt: DataTransfer): File[] {
  const files: File[] = [];
  if (dt.items) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }
  if (files.length === 0 && dt.files) {
    for (const f of Array.from(dt.files)) {
      if (f.type.startsWith("image/")) files.push(f);
    }
  }
  return files;
}

function extFromFile(file: File): string {
  const byName = /\.([a-z0-9]+)$/i.exec(file.name || "")?.[1];
  const byType = file.type.split("/")[1];
  return normalizeExt(byName || byType || "png");
}

async function storeImage(
  opts: LocalImageAssetsOptions,
  file: File,
): Promise<{ ref: string; filePath: string; src: string } | null> {
  let docPath = opts.getDocPath();
  if (!docPath) {
    docPath = await opts.ensureDocPath();
    if (!docPath) return null;
  }
  const loc = assetLocationFor(docPath);
  if (!loc) return null;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileName = makeAssetFileName(extFromFile(file));
  const filePath = `${loc.dirPath}/${fileName}`;
  await writeBinaryFile(filePath, bytes);
  return {
    ref: assetRef(loc, fileName),
    filePath,
    src: await toDisplayUrl(filePath),
  };
}

function insertImages(view: EditorView, entries: InsertableImage[], hint: string): void {
  const { state } = view;
  let pos = state.selection.from;
  const tr = state.tr;
  for (const entry of entries) {
    const node = state.schema.nodes.image.create({
      src: entry.src,
      ref: entry.ref,
      alt: hint,
      title: hint,
    });
    tr.insert(pos, node);
    pos += node.nodeSize;
  }
  view.dispatch(tr.scrollIntoView());
}

function toDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Stores pasted/dropped images next to the document and inserts portable refs. */
export const LocalImageAssets = Extension.create<LocalImageAssetsOptions>({
  name: "localImageAssets",

  addOptions() {
    return {
      getDocPath: () => null,
      ensureDocPath: async () => null,
      onImageStored: () => undefined,
      onImageError: () => undefined,
    };
  },

  addProseMirrorPlugins() {
    const opts = this.options;

    const handleFiles = (
      view: EditorView,
      files: File[],
      event: { preventDefault: () => void },
    ): boolean => {
      if (files.length === 0) return false;
      event.preventDefault();

      void (async () => {
        try {
          const stored: InsertableImage[] = [];
          for (const file of files) {
            if (isTauri()) {
              const result = await storeImage(opts, file);
              if (!result) return; // user cancelled Save-As
              stored.push({ ref: result.ref, src: result.src });
              opts.onImageStored(result.ref, result.filePath);
            } else {
              const dataUrl = await toDataUrl(file);
              stored.push({ ref: dataUrl, src: dataUrl });
              opts.onImageStored(dataUrl, file.name);
            }
          }
          if (stored.length === 0) return;
          insertImages(view, stored, stored.length === 1 ? "image" : "images");
        } catch (e) {
          opts.onImageError(String(e));
        }
      })();
      return true;
    };

    return [
      new Plugin({
        key: new PluginKey("mintLocalImageAssets"),
        props: {
          handlePaste(view, event) {
            const dt = event.clipboardData;
            if (!dt) return false;
            return handleFiles(view, imageFilesFromDataTransfer(dt), event);
          },
          handleDrop(view, event) {
            const dt = event.dataTransfer;
            if (!dt) return false;
            return handleFiles(view, imageFilesFromDataTransfer(dt), event);
          },
        },
      }),
    ];
  },
});

/**
 * Walk the doc and rewrite image `src` to webview-displayable URLs so
 * figures render. Hand-written relative refs (`![](docs/a.png)`) carry no
 * `ref` attr — adopt the `src` as the portable ref so serialization keeps
 * writing the relative path. Call after loading Markdown.
 */
export async function resolveImageSrcs(
  view: EditorView,
  docPath: string | null | undefined,
): Promise<void> {
  const { state } = view;
  const patches: { pos: number; ref: string }[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "image") return true;
    const ref =
      (node.attrs.ref as string | null) ?? (node.attrs.src as string | null);
    if (ref && !/^(https?:|data:|asset:|file:)/.test(ref)) {
      patches.push({ pos, ref });
    }
    return true;
  });
  if (patches.length === 0) return;

  let tx = state.tr;
  let dirty = false;
  for (const patch of patches) {
    const node = tx.doc.nodeAt(patch.pos);
    if (!node) continue;
    const resolved = await refToDisplayUrl(patch.ref, docPath);
    if (resolved && resolved !== node.attrs.src) {
      tx.setNodeMarkup(patch.pos, undefined, {
        ...node.attrs,
        src: resolved,
        ref: patch.ref,
      });
      dirty = true;
    }
  }
  if (dirty) view.dispatch(tx);
}
