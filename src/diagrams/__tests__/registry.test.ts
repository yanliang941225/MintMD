import { describe, expect, it } from "vitest";
import {
  diagramInsertItems,
  getDiagramRenderer,
  installBuiltinDiagrams,
  isDiagramLanguage,
  normalizeDiagramLanguage,
} from "../index";

describe("diagram registry", () => {
  it("registers the built-in renderers", () => {
    installBuiltinDiagrams();
    for (const lang of [
      "mermaid",
      "echarts",
      "dot",
      "markmap",
      "wavedrom",
      "plantuml",
    ]) {
      expect(isDiagramLanguage(lang), lang).toBe(true);
    }
    expect(isDiagramLanguage("js")).toBe(false);
    expect(isDiagramLanguage("")).toBe(false);
  });

  it("resolves aliases to the same renderer", () => {
    installBuiltinDiagrams();
    expect(getDiagramRenderer("dot")?.id).toBe("graphviz");
    expect(getDiagramRenderer("gv")?.id).toBe("graphviz");
    expect(getDiagramRenderer("MINDMAP")?.id).toBe("markmap");
    expect(getDiagramRenderer("unknown-lang")).toBeNull();
  });

  it("exposes toolbar templates for every renderer", () => {
    installBuiltinDiagrams();
    const items = diagramInsertItems();
    expect(items.length).toBeGreaterThanOrEqual(8);
    for (const item of items) {
      expect(item.template.length).toBeGreaterThan(0);
      expect(item.language.length).toBeGreaterThan(0);
    }
    expect(items.some((i) => i.id === "mermaid")).toBe(true);
    expect(items.some((i) => i.id === "echarts-bar")).toBe(true);
  });

  it("clamps unknown languages to a renderable one", () => {
    installBuiltinDiagrams();
    expect(normalizeDiagramLanguage("mermaid")).toBe("mermaid");
    expect(normalizeDiagramLanguage("flowchart")).toBe("mermaid");
    expect(normalizeDiagramLanguage("barchart")).toBe("echarts-bar");
    expect(normalizeDiagramLanguage("pptx")).toBe("mermaid");
    expect(normalizeDiagramLanguage(undefined)).toBe("mermaid");
    expect(isDiagramLanguage(normalizeDiagramLanguage("whatever"))).toBe(true);
  });
});
