/** Open-whiteboard requests emitted by the diagram node view. */
export interface WhiteboardEditRequest {
  language: string;
  source: string;
  pos: number;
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
