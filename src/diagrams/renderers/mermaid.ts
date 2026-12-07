import type { DiagramRenderer } from "../types";

let mermaidReady: Promise<typeof import("mermaid").default> | null = null;

async function loadMermaid() {
  if (!mermaidReady) {
    mermaidReady = import("mermaid").then((m) => m.default);
  }
  return mermaidReady;
}

export const mermaidRenderer: DiagramRenderer = {
  id: "mermaid",
  label: "Mermaid 图（流程/时序/类图…）",
  languages: ["mermaid"],
  template: `graph TD
    A[开始] --> B{判断}
    B -->|是| C[执行]
    B -->|否| D[结束]
`,
  async render(container, source, theme) {
    const mermaid = await loadMermaid();
    mermaid.initialize({
      startOnLoad: false,
      theme: theme === "dark" ? "dark" : "neutral",
      securityLevel: "strict",
      fontFamily: "inherit",
    });
    const id = `mmd-${Math.random().toString(36).slice(2, 9)}`;
    const { svg } = await mermaid.render(id, source);
    container.innerHTML = svg;
    const svgEl = container.querySelector("svg");
    if (svgEl) {
      // Scale the WHOLE drawing to the box (text + lifelines together)
      // instead of letting the SVG sit at natural size with only the
      // container stretching around it.
      svgEl.style.maxWidth = "none";
      svgEl.style.width = "100%";
      svgEl.style.height = "100%";
      if (!svgEl.hasAttribute("preserveAspectRatio")) {
        svgEl.setAttribute("preserveAspectRatio", "xMidYMid meet");
      }
    }
    return () => {
      container.innerHTML = "";
    };
  },
};
