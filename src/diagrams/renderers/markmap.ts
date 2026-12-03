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
    // markmap-view types expect an SVGElement; in practice it accepts the
    // parent HTML element and creates its own <svg> inside.
    const mm = Markmap.create(container as unknown as SVGElement, {
      color: (node: { state?: { color?: string } }) =>
        (node.state?.color as string | undefined) ?? null,
      duration: 0,
    } as never, root);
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
