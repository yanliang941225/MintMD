/**
 * Professional diagram element templates for the whiteboard palette.
 * Each builder returns one or more Excalidraw scene elements (grouped),
 * ready to append via `excalidrawAPI.updateScene`.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

type El = Record<string, any>;

let seq = 0;
function uid(): string {
  seq += 1;
  return `pal-${Date.now().toString(36)}-${seq}`;
}

function base(type: string, x: number, y: number, w: number, h: number, groupId?: string): El {
  return {
    id: uid(),
    type,
    x,
    y,
    width: w,
    height: h,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: groupId ? [groupId] : [],
    roundness: type === "rectangle" ? { type: 3 } : null,
    seed: Math.floor(Math.random() * 2 ** 31),
    version: 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
  };
}

function rect(x: number, y: number, w: number, h: number, g: string, fill = "transparent", round = true): El {
  const e = base("rectangle", x, y, w, h, g);
  e.backgroundColor = fill;
  e.roundness = round ? { type: 3 } : { type: 2 };
  return e;
}

function ellipse(x: number, y: number, w: number, h: number, g: string, fill = "transparent"): El {
  const e = base("ellipse", x, y, w, h, g);
  e.backgroundColor = fill;
  return e;
}

function diamond(x: number, y: number, w: number, h: number, g: string, fill = "transparent"): El {
  const e = base("diamond", x, y, w, h, g);
  e.backgroundColor = fill;
  return e;
}

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  g: string,
  dashed = false,
): El {
  const e = base("line", Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), g);
  e.points = [
    [0, 0],
    [x2 - x1, y2 - y1],
  ];
  e.strokeStyle = dashed ? "dashed" : "solid";
  e.roundness = { type: 2 };
  return e;
}

function arrow(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  g: string,
  opts: { dashed?: boolean; start?: string | null; end?: string | null } = {},
): El {
  const e = base("arrow", x1, y1, x2 - x1, y2 - y1, g);
  e.points = [
    [0, 0],
    [x2 - x1, y2 - y1],
  ];
  e.strokeStyle = opts.dashed ? "dashed" : "solid";
  e.startArrowhead = opts.start ?? null;
  e.endArrowhead = opts.end ?? "arrow";
  e.roundness = { type: 2 };
  return e;
}

function text(x: number, y: number, content: string, g: string, size = 16, align: "center" | "left" = "center"): El {
  const e = base("text", x, y, content.length * size * 0.6, size * 1.4, g);
  e.text = content;
  e.fontSize = size;
  e.fontFamily = 3; // Helvetica-ish; 2 = hand-drawn
  e.textAlign = align;
  e.verticalAlign = "top";
  e.containerId = null;
  e.originalText = content;
  e.lineHeight = 1.25;
  e.strokeColor = "#1e1e1e";
  return e;
}

/* ==================== UML class diagram ==================== */

export function classBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const nameH = 42;
  const attrH = 52;
  const totalH = nameH + attrH + 52;
  return [
    rect(x, y, w, totalH, g),
    line(x, y + nameH, x + w, y + nameH, g),
    line(x, y + nameH + attrH, x + w, y + nameH + attrH, g),
    text(x + w / 2 - 40, y + 12, "ClassName", g, 17),
    text(x + 12, y + nameH + 8, "+ attr: Type", g, 13, "left"),
    text(x + 12, y + nameH + attrH + 8, "+ method(): void", g, 13, "left"),
  ];
}

export function interfaceBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const h = 110;
  return [
    rect(x, y, w, h, g),
    text(x + w / 2 - 60, y + 10, "«interface»", g, 13),
    text(x + w / 2 - 40, y + 34, "Interface", g, 17),
    line(x, y + 62, x + w, y + 62, g),
    text(x + 12, y + 72, "+ method(): void", g, 13, "left"),
  ];
}

export function enumBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 200;
  const h = 100;
  return [
    rect(x, y, w, h, g),
    text(x + w / 2 - 50, y + 10, "«enumeration»", g, 12),
    text(x + w / 2 - 28, y + 32, "Enum", g, 16),
    line(x, y + 58, x + w, y + 58, g),
    text(x + 12, y + 68, "VALUE_A", g, 13, "left"),
  ];
}

export function noteBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 180;
  const h = 110;
  return [
    rect(x, y, w, h, g, "#fff59d"),
    text(x + 12, y + 12, "注释 / 说明", g, 14, "left"),
    text(x + 12, y + 40, "附加信息…", g, 12, "left"),
  ];
}

/* ==================== UML relationships ==================== */

export function inheritance(x = 80, y = 140): El[] {
  const g = uid();
  return [arrow(x, y, x + 160, y, g, { end: "triangle_outline", start: null })];
}

export function realization(x = 80, y = 140): El[] {
  const g = uid();
  return [arrow(x, y, x + 160, y, g, { end: "triangle_outline", start: null, dashed: true })];
}

export function composition(x = 80, y = 140): El[] {
  const g = uid();
  const head = ellipse(x - 6, y - 8, 16, 16, g, "#1e1e1e");
  return [head, arrow(x + 8, y, x + 160, y, g, { start: null, end: null })];
}

export function aggregation(x = 80, y = 140): El[] {
  const g = uid();
  const head = ellipse(x - 6, y - 8, 16, 16, g, "transparent");
  return [head, arrow(x + 8, y, x + 160, y, g, { start: null, end: null })];
}

export function dependency(x = 80, y = 140): El[] {
  const g = uid();
  return [arrow(x, y, x + 160, y, g, { end: "arrow", start: null, dashed: true })];
}

export function association(x = 80, y = 140): El[] {
  const g = uid();
  return [arrow(x, y, x + 160, y, g, { end: "arrow", start: null })];
}

export function noteLink(x = 80, y = 140): El[] {
  const g = uid();
  return [line(x, y, x + 120, y, g, true)];
}

/* ==================== Use case ==================== */

export function actor(x = 80, y = 80): El[] {
  const g = uid();
  const w = 60;
  const h = 110;
  return [
    ellipse(x + 16, y, 28, 28, g),
    line(x + 30, y + 28, x + 30, y + 72, g),
    line(x + 30, y + 40, x + 10, y + 58, g),
    line(x + 30, y + 40, x + 50, y + 58, g),
    line(x + 30, y + 72, x + 12, y + 98, g),
    line(x + 30, y + 72, x + 48, y + 98, g),
    text(x + w / 2 - 30, y + h - 6, "Actor", g, 13),
  ];
}

export function useCase(x = 80, y = 80): El[] {
  const g = uid();
  const w = 170;
  const h = 72;
  return [
    ellipse(x, y, w, h, g),
    text(x + w / 2 - 36, y + h / 2 - 10, "用例名", g, 15),
  ];
}

export function systemBoundary(x = 80, y = 80): El[] {
  const g = uid();
  const w = 260;
  const h = 180;
  return [
    rect(x, y, w, h, g, "transparent", false),
    text(x + w / 2 - 30, y + 8, "系统", g, 15),
  ];
}

/* ==================== Flowchart ==================== */

export function flowStart(x = 80, y = 80): El[] {
  const g = uid();
  const w = 150;
  const h = 56;
  return [
    rect(x, y, w, h, g, "#d1fae5"),
    text(x + w / 2 - 24, y + h / 2 - 10, "开始", g, 15),
  ];
}

export function flowEnd(x = 80, y = 80): El[] {
  const g = uid();
  const w = 150;
  const h = 56;
  return [
    rect(x, y, w, h, g, "#fee2e2"),
    text(x + w / 2 - 24, y + h / 2 - 10, "结束", g, 15),
  ];
}

export function flowProcess(x = 80, y = 80): El[] {
  const g = uid();
  const w = 170;
  const h = 64;
  return [
    rect(x, y, w, h, g, "#e0f2fe"),
    text(x + w / 2 - 32, y + h / 2 - 10, "处理步骤", g, 15),
  ];
}

export function flowDecision(x = 80, y = 80): El[] {
  const g = uid();
  const w = 170;
  const h = 110;
  return [
    diamond(x, y, w, h, g, "#fef3c7"),
    text(x + w / 2 - 24, y + h / 2 - 10, "判断？", g, 15),
    text(x + 6, y + h / 2 + 14, "是", g, 12, "left"),
    text(x + w - 26, y + h / 2 + 14, "否", g, 12, "left"),
  ];
}

export function flowIO(x = 80, y = 80): El[] {
  const g = uid();
  const w = 170;
  const h = 60;
  // parallelogram ≈ rectangle skewed via two triangles is heavy; use
  // a plain rect with a distinct tint and slanted ends simulated by lines.
  return [
    rect(x, y, w, h, g, "#ede9fe", false),
    line(x + 18, y, x, y + h, g),
    line(x + w, y, x + w - 18, y + h, g),
    text(x + w / 2 - 32, y + h / 2 - 10, "输入/输出", g, 14),
  ];
}

export function flowDatabase(x = 80, y = 80): El[] {
  const g = uid();
  const w = 130;
  const h = 100;
  return [
    rect(x, y + 14, w, h - 14, g, "#ccfbf1"),
    ellipse(x, y, w, 30, g, "#ccfbf1"),
    text(x + w / 2 - 20, y + h / 2, "数据库", g, 14),
  ];
}

export function flowSubprocess(x = 80, y = 80): El[] {
  const g = uid();
  const w = 180;
  const h = 64;
  return [
    rect(x, y, w, h, g, "#e0f2fe"),
    line(x + 14, y, x + 14, y + h, g),
    line(x + w - 14, y, x + w - 14, y + h, g),
    text(x + w / 2 - 36, y + h / 2 - 10, "子流程", g, 15),
  ];
}

/* ==================== Common ==================== */

export function stickyNote(x = 80, y = 80): El[] {
  const g = uid();
  return [
    rect(x, y, 170, 130, g, "#fef08a"),
    text(x + 12, y + 14, "便签", g, 15, "left"),
    text(x + 12, y + 44, "随手记…", g, 12, "left"),
  ];
}

export function labelText(x = 80, y = 80): El[] {
  const g = uid();
  return [text(x, y, "文本标注", g, 18, "left")];
}

export function legend(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const h = 120;
  return [
    rect(x, y, w, h, g, "#f5f5f4", false),
    text(x + 12, y + 10, "图例", g, 14, "left"),
    line(x + 16, y + 44, x + 60, y + 44, g),
    text(x + 70, y + 36, "实线 = 关联", g, 12, "left"),
    line(x + 16, y + 72, x + 60, y + 72, g, true),
    text(x + 70, y + 64, "虚线 = 依赖", g, 12, "left"),
    text(x + 16, y + 94, "◇ 聚合 · ◆ 组合", g, 12, "left"),
  ];
}

/* ==================== palette registry ==================== */

export interface PaletteItem {
  id: string;
  /** i18n key for the label. */
  labelKey: string;
  /** Short glyph preview shown in the palette. */
  preview: string;
  build: (x: number, y: number) => El[];
}

export interface PaletteGroup {
  id: string;
  /** i18n key for the group title. */
  titleKey: string;
  items: PaletteItem[];
}

export const PALETTE_GROUPS: PaletteGroup[] = [
  {
    id: "umlClass",
    titleKey: "palette.umlClass",
    items: [
      { id: "class", labelKey: "palette.class", preview: "▢", build: classBox },
      { id: "iface", labelKey: "palette.interface", preview: "◫", build: interfaceBox },
      { id: "enum", labelKey: "palette.enum", preview: "☰", build: enumBox },
      { id: "note", labelKey: "palette.note", preview: "🗒", build: noteBox },
    ],
  },
  {
    id: "umlRel",
    titleKey: "palette.umlRel",
    items: [
      { id: "inherit", labelKey: "palette.inheritance", preview: "△—", build: inheritance },
      { id: "realize", labelKey: "palette.realization", preview: "△-", build: realization },
      { id: "compose", labelKey: "palette.composition", preview: "◆—", build: composition },
      { id: "aggreg", labelKey: "palette.aggregation", preview: "◇—", build: aggregation },
      { id: "depend", labelKey: "palette.dependency", preview: "⇢", build: dependency },
      { id: "assoc", labelKey: "palette.association", preview: "→", build: association },
      { id: "notelink", labelKey: "palette.noteLink", preview: "- -", build: noteLink },
    ],
  },
  {
    id: "umlUseCase",
    titleKey: "palette.umlUseCase",
    items: [
      { id: "actor", labelKey: "palette.actor", preview: "⚇", build: actor },
      { id: "usecase", labelKey: "palette.useCase", preview: "◯", build: useCase },
      { id: "boundary", labelKey: "palette.systemBoundary", preview: "▭", build: systemBoundary },
    ],
  },
  {
    id: "flow",
    titleKey: "palette.flow",
    items: [
      { id: "fstart", labelKey: "palette.flowStart", preview: "▢", build: flowStart },
      { id: "fend", labelKey: "palette.flowEnd", preview: "▣", build: flowEnd },
      { id: "fproc", labelKey: "palette.flowProcess", preview: "▤", build: flowProcess },
      { id: "fdec", labelKey: "palette.flowDecision", preview: "◇", build: flowDecision },
      { id: "fio", labelKey: "palette.flowIO", preview: "▱", build: flowIO },
      { id: "fdb", labelKey: "palette.flowDatabase", preview: "⬡", build: flowDatabase },
      { id: "fsub", labelKey: "palette.flowSubprocess", preview: "▥", build: flowSubprocess },
    ],
  },
  {
    id: "common",
    titleKey: "palette.common",
    items: [
      { id: "sticky", labelKey: "palette.sticky", preview: "🗒", build: stickyNote },
      { id: "label", labelKey: "palette.label", preview: "T", build: labelText },
      { id: "legend", labelKey: "palette.legend", preview: "❑", build: legend },
    ],
  },
];

/** Insert position offset so repeated clicks don't stack exactly. */
let dropOffset = 0;
export function nextDropPosition(): { x: number; y: number } {
  dropOffset = (dropOffset + 1) % 6;
  return { x: 80 + dropOffset * 28, y: 80 + dropOffset * 28 };
}
