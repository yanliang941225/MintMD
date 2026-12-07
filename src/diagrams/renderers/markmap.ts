import type { DiagramRenderer } from "../types";

export const markmapRenderer: DiagramRenderer = {
  id: "markmap",
  label: "Markmap 思维导图",
  languages: ["markmap", "mindmap"],
  template: `# 思维导图
## 分支一
### 要点 1
### 要点 2
## 分支二
### 要点 3
`,
  async render(container, source, theme) {
    const [{ Transformer }, { Markmap }] = await Promise.all([
      import("markmap-lib"),
      import("markmap-view"),
    ]);
    const transformer = new Transformer();
    const { root } = transformer.transform(source);
    container.style.minHeight = "260px";
    container.innerHTML = "";
    // Markmap.create renders into an <svg> — pass a real SVG node or it
    // only injects styles and draws nothing.
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.style.display = "block";
    container.appendChild(svg);
    // Keep markmap's own palette — a null color() hides the connector lines.
    const mm = Markmap.create(svg, { duration: 0 } as never, root);
    void theme;
    mm.fit();
    return () => {
      try {
        mm.destroy();
      } catch {
        /* older markmap without destroy() */
      }
      container.innerHTML = "";
    };
  },
};
