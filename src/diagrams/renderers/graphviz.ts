import type { DiagramRenderer } from "../types";

export const graphvizRenderer: DiagramRenderer = {
  id: "graphviz",
  label: "GraphViz 关系图",
  languages: ["dot", "graphviz", "gv"],
  template: `digraph G {
  rankdir=LR;
  node [shape=box, style=rounded, fontsize=12];
  A [label="输入"];
  B [label="处理"];
  C [label="输出"];
  A -> B -> C;
}
`,
  async render(container, source, theme) {
    const { Graphviz } = await import("@hpcc-js/wasm-graphviz");
    const graphviz = await Graphviz.load();
    const colored =
      theme === "dark"
        ? source.replace(/\}\s*$/, '\n  graph [bgcolor="transparent"];\n  node [fontcolor="#e7e5e4", color="#a8a29e"];\n  edge [color="#a8a29e"];\n}')
        : source;
    const svg = graphviz.dot(colored);
    container.innerHTML = svg;
    const svgEl = container.querySelector("svg");
    if (svgEl) {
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
