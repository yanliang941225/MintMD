import type { DiagramRenderer } from "../types";

const TEMPLATES: Record<string, string> = {
  bar: `{
  "title": { "text": "示例柱状图" },
  "tooltip": {},
  "xAxis": { "data": ["周一", "周二", "周三", "周四", "周五"] },
  "yAxis": {},
  "series": [{ "type": "bar", "data": [120, 200, 150, 80, 70] }]
}`,
  line: `{
  "title": { "text": "示例折线图" },
  "xAxis": { "type": "category", "data": ["一月", "二月", "三月", "四月", "五月"] },
  "yAxis": { "type": "value" },
  "series": [{ "type": "line", "smooth": true, "data": [40, 62, 51, 88, 102] }]
}`,
  pie: `{
  "title": { "text": "示例饼图", "left": "center" },
  "tooltip": { "trigger": "item" },
  "series": [{
    "type": "pie",
    "radius": "60%",
    "data": [
      { "name": "A", "value": 40 },
      { "name": "B", "value": 30 },
      { "name": "C", "value": 20 },
      { "name": "D", "value": 10 }
    ]
  }]
}`,
};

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
    try {
      option = JSON.parse(source);
    } catch (e) {
      throw new Error(`ECharts 配置不是合法 JSON：${e}`);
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
