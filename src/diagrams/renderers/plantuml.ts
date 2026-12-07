import type { DiagramRenderer } from "../types";

export const plantumlRenderer: DiagramRenderer = {
  id: "plantuml",
  label: "PlantUML 图",
  languages: ["plantuml", "puml"],
  template: `@startuml
Alice -> Bob: 请求
Bob --> Alice: 响应
@enduml
`,
  async render(container, source, theme) {
    const encoder = await import("plantuml-encoder");
    const encode =
      (encoder as unknown as { encode?: (s: string) => string }).encode ??
      (encoder as unknown as { default: { encode: (s: string) => string } }).default
        .encode;
    const encoded = encode(source.trim());
    // Public PlantUML server; offline → surfaced as a visible error card.
    const base = theme === "dark" ? "plantuml/svg/~1" : "plantuml/svg/";
    const url = `https://www.plantuml.com/${base}${encoded}`;

    container.innerHTML = "";
    const img = document.createElement("img");
    img.alt = "PlantUML diagram";
    // scale the whole image with the box — object-fit keeps the aspect
    img.style.width = "100%";
    img.style.height = "100%";
    img.style.maxWidth = "none";
    img.style.objectFit = "contain";
    container.appendChild(img);

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () =>
        reject(new Error("PlantUML 渲染需要网络（或检查语法）"));
      img.src = url;
    });
    return () => {
      container.innerHTML = "";
    };
  },
};
