import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { CellSelection } from "@tiptap/pm/tables";

/**
 * Drag-to-select multiple table cells.
 *
 * prosemirror-tables' built-in handler tracks drag via mousemove but never
 * preventDefaults the mousedown — the browser starts a native text
 * selection whose event targets stay pinned to the original cell, so the
 * cell-boundary comparison never fires and multi-cell selection silently
 * does nothing. This plugin takes over: it suppresses native selection on
 * mousedown inside a cell and creates a CellSelection when the drag
 * crosses into a different cell.
 */
export const TableCellDrag = Extension.create({
  name: "tableCellDrag",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown(view, event) {
              if (event.button !== 0) return false;
              // Find the TD/TH ancestor of the mousedown target.
              let el = event.target as HTMLElement | null;
              let cellEl: HTMLElement | null = null;
              while (el && el !== view.dom) {
                if (el.nodeName === "TD" || el.nodeName === "TH") {
                  cellEl = el;
                  break;
                }
                el = el.parentElement;
              }
              if (!cellEl) return false;

              // Stop native text selection — it would pin event targets to
              // the original cell and break the drag tracking below.
              event.preventDefault();

              const startPos = view.posAtCoords({
                left: event.clientX,
                top: event.clientY,
              });
              if (!startPos) return false;
              const startCellPos = cellPosAt(view, startPos.inside);
              if (startCellPos == null) return false;

              const onMove = (e: MouseEvent) => {
                const p = view.posAtCoords({ left: e.clientX, top: e.clientY });
                if (!p) return;
                const curCell = cellPosAt(view, p.inside);
                if (curCell == null || curCell === startCellPos) return;
                const sel = CellSelection.create(
                  view.state.doc,
                  startCellPos,
                  curCell,
                );
                if (!view.state.selection.eq(sel)) {
                  view.dispatch(view.state.tr.setSelection(sel));
                }
              };
              const onUp = () => {
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("mouseup", onUp);
              };
              window.addEventListener("mousemove", onMove);
              window.addEventListener("mouseup", onUp);
              return false;
            },
          },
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
