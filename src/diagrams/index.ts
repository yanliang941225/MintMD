import { registerDiagram } from "./registry";
import { mermaidRenderer } from "./renderers/mermaid";
import { echartsRenderers } from "./renderers/echarts";
import { markmapRenderer } from "./renderers/markmap";
import { graphvizRenderer } from "./renderers/graphviz";
import { wavedromRenderers } from "./renderers/wavedrom";
import { plantumlRenderer } from "./renderers/plantuml";
import { excalidrawRenderer } from "./renderers/excalidraw";

let registered = false;

/** Register every built-in diagram renderer (idempotent). */
export function installBuiltinDiagrams(): void {
  if (registered) return;
  registered = true;
  registerDiagram(mermaidRenderer);
  for (const r of echartsRenderers) registerDiagram(r);
  registerDiagram(markmapRenderer);
  registerDiagram(graphvizRenderer);
  for (const r of wavedromRenderers) registerDiagram(r);
  registerDiagram(plantumlRenderer);
  registerDiagram(excalidrawRenderer);
}

export {
  getDiagramRenderer,
  isDiagramLanguage,
  diagramInsertItems,
  normalizeDiagramLanguage,
} from "./registry";
export type { DiagramRenderer, DiagramTheme, DiagramInsertItem } from "./types";
