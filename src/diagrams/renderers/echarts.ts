import type { DiagramRenderer } from "../types";

/**
 * Two authoring modes for charts:
 * 1. Simple text — a few `key: value` lines (for everyone)
 * 2. Full ECharts option JSON — for professionals
 *
 * Simple format (comma-separated values):
 *   title: 示例柱状图
 *   type: bar | line | pie
 *   x: 周一,周二,周三
 *   y: 120,200,150
 * Pie uses `data: A=40,B=30,C=30`. Multi-series: `series: 名称=1,2,3 / 另一=4,5,6`.
 * An optional `height: 320` sets the chart height in pixels.
 */

export interface SimpleChartSpec {
  title?: string;
  type: "bar" | "line" | "pie";
  x: string[];
  series: { name: string; data: number[] }[];
  pie?: { name: string; value: number }[];
  height?: number;
}

function parseNumbers(raw: string): number[] {
  return raw
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s.replace(/[^\d.+-]/g, "")))
    .filter((n) => Number.isFinite(n));
}

function parseKvNumbers(raw: string): { name: string; value: number }[] {
  return raw
    .split(/[,，]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.search(/[=:：]/);
      if (i < 0) return { name: s, value: 0 };
      const name = s.slice(0, i).trim();
      const value = Number(s.slice(i + 1).replace(/[^\d.+-]/g, ""));
      return { name, value: Number.isFinite(value) ? value : 0 };
    });
}

/** Detect the simple `key: value` form (not JSON). */
export function isSimpleChartSpec(source: string): boolean {
  const t = source.trim();
  return t.length > 0 && !t.startsWith("{") && !t.startsWith("[");
}

export function parseSimpleChart(source: string): SimpleChartSpec {
  const fields: Record<string, string> = {};
  for (const line of source.split("\n")) {
    const i = line.search(/[=:：]/);
    if (i <= 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key && val) fields[key] = val;
  }

  const rawType = (fields.type || fields["图表"] || "bar").toLowerCase();
  const type: SimpleChartSpec["type"] = /pie|饼/.test(rawType)
    ? "pie"
    : /line|折线/.test(rawType)
      ? "line"
      : "bar";

  const title = fields.title || fields["标题"] || undefined;
  const height = fields.height ? Number(fields.height.replace(/[^\d]/g, "")) : undefined;

  // x categories
  const x = (fields.x || fields.x轴 || fields["x轴"] || fields["类目"] || "")
    .split(/[,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // series: either `y: 1,2,3` or `series: 名=.. / 名=..`
  const series: { name: string; data: number[] }[] = [];
  const pie: { name: string; value: number }[] = [];

  if (type === "pie") {
    const raw = fields.data || fields.data2 || fields["数据"] || fields.y || "";
    pie.push(...parseKvNumbers(raw));
    if (!pie.length && fields.y) pie.push(...parseKvNumbers(fields.y));
  } else if (fields.series) {
    for (const part of fields.series.split(/\s*\/\s*/)) {
      const eq = part.search(/[=:：]/);
      if (eq < 0) continue;
      series.push({
        name: part.slice(0, eq).trim() || "系列",
        data: parseNumbers(part.slice(eq + 1)),
      });
    }
  } else if (fields.y || fields["数据"]) {
    series.push({ name: fields.name || fields["名称"] || "数值", data: parseNumbers(fields.y || fields["数据"] || "") });
  }

  return { title, type, x, series, pie, height: height && height > 0 ? height : undefined };
}

export function simpleChartToOption(spec: SimpleChartSpec): Record<string, unknown> {
  // Tight grid — ECharts' defaults waste a lot of margin around the plot.
  const grid = {
    top: spec.title ? 40 : 12,
    bottom: 10,
    left: 8,
    right: 16,
    containLabel: true,
  };
  if (spec.type === "pie") {
    return {
      ...(spec.title
        ? { title: { text: spec.title, left: "center", top: 4, textStyle: { fontSize: 13 } } }
        : {}),
      // Tooltips off by default — the hover popup read as a big blank mask.
      tooltip: { show: false },
      series: [
        {
          type: "pie",
          radius: "68%",
          center: ["50%", spec.title ? "56%" : "50%"],
          data: spec.pie && spec.pie.length ? spec.pie : [{ name: "无数据", value: 0 }],
        },
      ],
    };
  }
  return {
    ...(spec.title
      ? { title: { text: spec.title, left: "center", top: 2, textStyle: { fontSize: 13 } } }
      : {}),
    tooltip: { show: false },
    legend: spec.series.length > 1 ? { top: 22, itemHeight: 8, textStyle: { fontSize: 11 } } : undefined,
    grid,
    xAxis: { type: "category", data: spec.x },
    yAxis: { type: "value" },
    series: spec.series.map((s) => ({
      name: s.name,
      type: spec.type,
      smooth: spec.type === "line",
      data: s.data,
    })),
  };
}

const SIMPLE_TEMPLATES: Record<string, string> = {
  bar: `title: 示例柱状图
type: bar
x: 周一,周二,周三,周四,周五
y: 120,200,150,80,70`,
  line: `title: 示例折线图
type: line
x: 一月,二月,三月,四月,五月
y: 40,62,51,88,102`,
  pie: `title: 示例饼图
type: pie
data: A=40,B=30,C=20,D=10`,
};

// Inserted blocks start as full ECharts JSON — the native option object is
// what power users want to edit. The simple form regenerates the same shape.
const TEMPLATES: Record<string, string> = Object.fromEntries(
  Object.entries(SIMPLE_TEMPLATES).map(([k, v]) => [
    k,
    JSON.stringify(simpleChartToOption(parseSimpleChart(v)), null, 2),
  ]),
);

export const echartsRenderers: DiagramRenderer[] = (
  [
    { id: "echarts-bar", label: "ECharts 柱状图", lang: "echarts-bar", key: "bar" },
    { id: "echarts-line", label: "ECharts 折线图", lang: "echarts-line", key: "line" },
    { id: "echarts-pie", label: "ECharts 饼图", lang: "echarts-pie", key: "pie" },
    { id: "echarts", label: "ECharts 自定义", lang: "echarts", key: "bar" },
  ] as const
).map((spec) => ({
  id: spec.id,
  label: spec.label,
  languages: [spec.lang],
  template: TEMPLATES[spec.key],
  async render(container, source, theme) {
    const echarts = await import("echarts");
    let option: unknown;
    if (isSimpleChartSpec(source)) {
      option = simpleChartToOption(parseSimpleChart(source));
    } else {
      try {
        option = JSON.parse(source);
      } catch (e) {
        throw new Error(
          `无法识别的图表数据（支持简单写法 title/x/y 或完整 JSON）：${e}`,
        );
      }
    }
    const chart = echarts.init(container, theme === "dark" ? "dark" : undefined, {
      renderer: "canvas",
    });
    chart.setOption(option as Parameters<typeof chart.setOption>[0]);
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(container);
    return () => {
      ro.disconnect();
      chart.dispose();
      container.innerHTML = "";
    };
  },
}));
