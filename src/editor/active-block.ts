import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * Marks the top-level block containing the text cursor with `is-active-block`.
 * Used by 专注模式 to keep the current paragraph crisp while dimming the rest.
 */
export const ActiveBlock = Extension.create({
  name: "activeBlock",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("mintActiveBlock"),
        props: {
          decorations(state) {
            const { selection, doc } = state;
            const { $from } = selection;
            // top-level child that contains the cursor
            const depth = $from.depth;
            const topPos = depth > 0 ? $from.before(1) : $from.pos;
            const topNode = doc.childAfter(topPos).node;
            if (!topNode || topNode.isText) return DecorationSet.empty;
            const start = topPos;
            const end = start + topNode.nodeSize;
            return DecorationSet.create(doc, [
              Decoration.node(start, end, { class: "is-active-block" }),
            ]);
          },
        },
      }),
    ];
  },
});
