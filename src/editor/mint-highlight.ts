import { Mark, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    mintHighlight: {
      /** Set highlight mark */
      setMintHighlight: () => ReturnType;
      /** Toggle highlight mark */
      toggleMintHighlight: () => ReturnType;
      /** Unset highlight mark */
      unsetMintHighlight: () => ReturnType;
    };
  }
}

export interface HighlightOptions {
  HTMLAttributes: Record<string, unknown>;
}

/** ==highlighted text== */
export const HighlightMark = Mark.create<HighlightOptions>({
  name: "mintHighlight",
  addOptions() {
    return { HTMLAttributes: {} };
  },

  addStorage() {
    return {
      markdown: {
        serialize: {
          open: "==",
          close: "==",
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "mark" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "mark",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },
  addCommands() {
    return {
      setMintHighlight:
        () =>
        ({ commands }) =>
          commands.setMark(this.name),
      toggleMintHighlight:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
      unsetMintHighlight:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});
