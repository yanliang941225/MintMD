/** Open-whiteboard requests emitted by slash menu / diagram node views. */
export interface WhiteboardEditRequest {
  language: string;
  source: string;
  /**
   * Document position of the target diagram block, or -1 when inserting a
   * brand-new board (slash menu).
   */
  pos: number;
  /** insert = create a new block; replace = update the block at `pos`. */
  mode: "insert" | "replace";
}

type Listener = (req: WhiteboardEditRequest) => void;
const listeners = new Set<Listener>();

export function onWhiteboardEdit(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitWhiteboardEdit(req: WhiteboardEditRequest): void {
  listeners.forEach((fn) => fn(req));
}
