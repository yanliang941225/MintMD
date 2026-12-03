import type { DiagramRenderer } from "../types";

const TEMPLATES: Record<string, string> = {
  timing: `{
  "signal": [
    { "name": "clk", "wave": "p......." },
    { "name": "dat", "wave": "x.345x..", "data": ["head", "body", "tail"] },
    { "name": "req", "wave": "0.1..0.." }
  ]
}`,
  logic: `{
  "signal": [
    { "name": "A", "wave": "010101" },
    { "name": "B", "wave": "001100" },
    { "name": "Y", "wave": "011101" }
  ]
}`,
};

async function loadRenderer() {
  const [wavedrom, defaultSkin, darkSkin] = await Promise.all([
    import("wavedrom"),
    import("wavedrom/skins/default.js"),
    import("wavedrom/skins/dark.js"),
  ]);
  return {
    renderWaveElement: (
      wavedrom as unknown as {
        renderWaveElement: (
          index: number,
          source: unknown,
          el: HTMLElement,
          skin: unknown,
        ) => void;
      }
    ).renderWaveElement,
    defaultSkin: (defaultSkin as { default?: unknown }).default ?? defaultSkin,
    darkSkin: (darkSkin as { dark?: unknown }).dark ?? darkSkin,
  };
}

function buildRenderers(): DiagramRenderer[] {
  return (
    [
      { id: "wavedrom", label: "WaveDrom 时序波形", lang: "wavedrom", key: "timing" },
      { id: "wavedrom-logic", label: "WaveDrom 逻辑波形", lang: "wavedrom-logic", key: "logic" },
    ] as const
  ).map((spec) => ({
    id: spec.id,
    label: spec.label,
    languages: [spec.lang, ...(spec.lang === "wavedrom" ? ["signal"] : [])],
    template: TEMPLATES[spec.key],
    async render(container, source, theme) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(source);
      } catch (e) {
        throw new Error(`WaveDrom 需要合法 WaveJSON：${e}`);
      }
      const { renderWaveElement, defaultSkin, darkSkin } = await loadRenderer();
      container.innerHTML = "";
      const holder = document.createElement("div");
      holder.className = "wavedrom-holder";
      container.appendChild(holder);
      const skin = theme === "dark" ? darkSkin : defaultSkin;
      // renderWaveElement appends an <svg> into holder
      renderWaveElement(Math.floor(Math.random() * 1e6), parsed, holder, skin);
      if (!holder.querySelector("svg")) {
        throw new Error("WaveDrom 渲染失败");
      }
      return () => {
        container.innerHTML = "";
      };
    },
  }));
}

export const wavedromRenderers: DiagramRenderer[] = buildRenderers();
