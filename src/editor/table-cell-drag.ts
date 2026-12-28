import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { CellSelection } from "@tiptap/pm/tables";

/**
 * Drag-to-select multiple table cells.
 *
 * prosemirror-tables' built-in handler never preventDefaults the mousedown,
 * so the browser starts a native text selection whose event targets stay
 * pinned to the original cell — the cell-boundary comparison never fires
 * and multi-cell drag selection silently does nothing. Cell content is also
 * wrapped in a <p>, so a naive TD/TH nodeName check on the event target
 * misses.
 *
 * This plugin attaches its own capture-phase mousedown listener directly
 * on the editor DOM (bypassing ProseMirror's handleDOMEvents dispatch,
 * which differs across engines and let the built-in handler interfere),
 * suppresses native selection, and creates a CellSelection when the drag
 * crosses into a different cell.
 */
export const TableCellDrag = Extension.create({
  name: "tableCellDrag",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view(editorView) {
          const onMouseDown = (event: MouseEvent) => {
            if (event.button !== 0) return;
            // Find the TD/TH ancestor of the mousedown target.
            let el = event.target as HTMLElement | null;
            let inCell = false;
            while (el && el !== editorView.dom) {
              if (el.nodeName === "TD" || el.nodeName === "TH") {
                inCell = true;
                break;
              }
              el = el.parentElement;
            }
            if (!inCell) return;

            // Stop native text selection and prevent ProseMirror's own
            // mousedown handling (including the built-in cell-selection
            // plugin) from running — we own the drag from here.
            event.preventDefault();
            event.stopPropagation();

            const startPos = editorView.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            if (!startPos) return;
            const startCellPos = cellPosAt(editorView, startPos.inside);
            if (startCellPos == null) return;

            const onMove = (e: MouseEvent) => {
              const p = editorView.posAtCoords({
                left: e.clientX,
                top: e.clientY,
              });
              if (!p) return;
              const curCell = cellPosAt(editorView, p.inside);
              if (curCell == null || curCell === startCellPos) return;
              const sel = CellSelection.create(
                editorView.state.doc,
                startCellPos,
                curCell,
              );
              if (!editorView.state.selection.eq(sel)) {
                editorView.dispatch(editorView.state.tr.setSelection(sel));
              }
            };
            const onUp = () => {
              window.removeEventListener("mousemove", onMove);
              window.removeEventListener("mouseup", onUp);
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);
          };

          // Capture phase runs before ProseMirror's own listener.
          editorView.dom.addEventListener("mousedown", onMouseDown, true);
          return {
            destroy() {
              editorView.dom.removeEventListener("mousedown", onMouseDown, true);
            },
          };
        },
      }),
    ];
  },
});

/** Position of the cell (TD/TH) containing `pos`, or null. */
function cellPosAt(view: EditorView, pos: number | null | undefined): number | null {
  if (pos == null) return null;
  try {
    const $pos = view.state.doc.resolve(pos);
    for (let d = $pos.depth; d >= 0; d--) {
      const node = $pos.node(d);
      if (node.type.spec.tableRole === "cell" || node.type.spec.tableRole === "header_cell") {
        return $pos.before(d);
      }
    }
  } catch {
    /* outside doc */
  }
  return null;
}
