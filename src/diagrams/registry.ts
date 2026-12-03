import type { DiagramInsertItem, DiagramRenderer } from "./types";

const renderers: DiagramRenderer[] = [];
const byLanguage = new Map<string, DiagramRenderer>();

export function registerDiagram(renderer: DiagramRenderer): void {
  renderers.push(renderer);
  for (const lang of renderer.languages) {
    byLanguage.set(lang.toLowerCase(), renderer);
  }
}

export function getDiagramRenderer(lang: string): DiagramRenderer | null {
  if (!lang) return null;
  return byLanguage.get(lang.toLowerCase()) ?? null;
}

export function isDiagramLanguage(lang: string): boolean {
  return getDiagramRenderer(lang) !== null;
}

/** Toolbar insert menu items, grouped in registration order. */
export function diagramInsertItems(): DiagramInsertItem[] {
  return renderers.map((r) => ({
    id: r.id,
    label: r.label,
    language: r.languages[0],
    template: r.template,
  }));
}

/** Languages rendered as diagrams (for CSS / node-view decisions). */
export function diagramLanguages(): string[] {
  return [...byLanguage.keys()];
}
