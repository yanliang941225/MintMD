import type { DiagramRenderer } from "../types";

/** Renders an Excalidraw scene JSON as inline SVG (visual whiteboard). */
export const excalidrawRenderer: DiagramRenderer = {
  id: "excalidraw",
  label: "画板 / 手绘图",
  languages: ["excalidraw", "draw", "whiteboard"],
  template: JSON.stringify({
    type: "excalidraw",
    version: 2,
    elements: [],
    appState: { viewBackgroundColor: "#ffffff" },
    files: {},
  }),
  async render(container, source) {
    const { parseScene, sceneToSvg } = await import(
      "../../panels/WhiteboardEditor"
    );
    const scene = parseScene(source);
    if (!scene.elements.length) {
      container.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "diagram-error";
      empty.style.display = "block";
      empty.textContent = "（空画板 — 点击「编辑画板」开始绘制）";
      container.appendChild(empty);
      return () => {
        container.innerHTML = "";
      };
    }
    const svg = await sceneToSvg(scene);
    container.innerHTML = svg;
    return () => {
      container.innerHTML = "";
    };
  },
};
