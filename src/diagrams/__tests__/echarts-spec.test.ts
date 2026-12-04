import { describe, expect, it } from "vitest";
import {
  isSimpleChartSpec,
  parseSimpleChart,
  simpleChartToOption,
} from "../renderers/echarts";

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
