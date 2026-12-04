import { describe, expect, it } from "vitest";
import {
  isSimpleChartSpec,
  parseSimpleChart,
  simpleChartToOption,
} from "../renderers/echarts";
import { BUILTIN_SKILLS, RECOMMENDED_MCP } from "../../types";

describe("agent extension catalog is real", () => {
  it("every MCP entry names an installable package and unique id", () => {
    const ids = new Set<string>();
    for (const s of RECOMMENDED_MCP) {
      expect(s.id, s.name).toBeTruthy();
      expect(ids.has(s.id), `duplicate id ${s.id}`).toBe(false);
      ids.add(s.id);
      expect(s.command).toBeTruthy();
      const pkg = s.args.find((a) => a.includes("/"));
      expect(pkg, `${s.name} must name an npm package`).toBeTruthy();
      expect(s.args[0]).toBe("-y");
    }
    // the two historically broken packages must be gone
    const pkgs = RECOMMENDED_MCP.map((s) => s.args.join(" "));
    expect(pkgs.some((p) => p.includes("server-fetch"))).toBe(false);
    expect(pkgs.some((p) => p.includes("server-sqlite"))).toBe(false);
  });

  it("every skill carries real prompt content", () => {
    for (const s of BUILTIN_SKILLS) {
      expect(s.content.length, s.name).toBeGreaterThan(80);
      expect(s.description.length, s.name).toBeGreaterThan(6);
    }
  });
});

describe("simple echarts spec", () => {
  it("detects simple vs JSON input", () => {
    expect(isSimpleChartSpec("title: t\ny: 1,2")).toBe(true);
    expect(isSimpleChartSpec('{"title":1}')).toBe(false);
  });

  it("parses a bar chart", () => {
    const spec = parseSimpleChart(
      ["title: 示例", "type: bar", "x: A,B,C", "y: 1,2,3"].join("\n"),
    );
    expect(spec.title).toBe("示例");
    expect(spec.type).toBe("bar");
    expect(spec.x).toEqual(["A", "B", "C"]);
    expect(spec.series[0].data).toEqual([1, 2, 3]);
  });

  it("parses a pie chart with key=value data", () => {
    const spec = parseSimpleChart(["type: pie", "data: 甲=40,乙=60"].join("\n"));
    expect(spec.type).toBe("pie");
    expect(spec.pie).toEqual([
      { name: "甲", value: 40 },
      { name: "乙", value: 60 },
    ]);
  });

  it("parses multi-series with the slash separator", () => {
    const spec = parseSimpleChart(
      ["type: line", "x: Q1,Q2", "series: 销售=10,20 / 成本=5,9"].join("\n"),
    );
    expect(spec.series).toEqual([
      { name: "销售", data: [10, 20] },
      { name: "成本", data: [5, 9] },
    ]);
  });

  it("builds a valid option for the bar template shape", () => {
    const option = simpleChartToOption(
      parseSimpleChart("title: t\nx: A,B\ny: 1,2"),
    ) as { series: { type: string; data: number[] }[] };
    expect(option.series[0].type).toBe("bar");
    expect(option.series[0].data).toEqual([1, 2]);
  });
});
