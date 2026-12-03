/**
 * Professional diagram element templates — UML / ER / flowchart.
 * Shapes use Excalidraw's semantic arrowheads (triangle_outline = inheritance,
 * diamond = composition, crowfoot_* = ER cardinality) so diagrams are
 * technically correct, not just decorative.
 *
 * Text labels that should edit in-place are bound to their container via
 * `containerId` / `boundElements` — double-click to type.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

export type El = Record<string, any>;

let seq = 0;
function uid(): string {
  seq += 1;
  return `pal-${Date.now().toString(36)}-${seq}`;
}

function base(
  type: string,
  x: number,
  y: number,
  w: number,
  h: number,
  groupId?: string,
): El {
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
    roughness: 0,
    opacity: 100,
    groupIds: groupId ? [groupId] : [],
    roundness: null,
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

function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  g: string,
  fill = "transparent",
  round: "round" | "sharp" | "small" = "round",
): El {
  const e = base("rectangle", x, y, w, h, g);
  e.backgroundColor = fill;
  e.roundness =
    round === "round" ? { type: 3 } : round === "small" ? { type: 2 } : null;
  return e;
}

function ellipse(x: number, y: number, w: number, h: number, g: string, fill = "transparent"): El {
  const e = base("ellipse", x, y, w, h, g);
  e.backgroundColor = fill;
  return e;
}

function diamondShape(x: number, y: number, w: number, h: number, g: string, fill = "transparent"): El {
  const e = base("diamond", x, y, w, h, g);
  e.backgroundColor = fill;
  return e;
}

function line(x1: number, y1: number, x2: number, y2: number, g: string, dashed = false): El {
  const e = base("line", Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1) || 1, Math.abs(y2 - y1) || 1, g);
  e.points = [
    [0, 0],
    [x2 - x1, y2 - y1],
  ];
  e.strokeStyle = dashed ? "dashed" : "solid";
  e.roundness = { type: 2 };
  return e;
}

type ArrowOpts = {
  dashed?: boolean;
  start?: string | null;
  end?: string | null;
};

function arrow(x1: number, y1: number, x2: number, y2: number, g: string, opts: ArrowOpts = {}): El {
  const e = base("arrow", x1, y1, x2 - x1, y2 - y1, g);
  e.points = [
    [0, 0],
    [x2 - x1, y2 - y1],
  ];
  e.strokeStyle = opts.dashed ? "dashed" : "solid";
  e.startArrowhead = opts.start ?? null;
  e.endArrowhead = opts.end ?? "arrow";
  e.roundness = { type: 2 };
  // width/height of arrows is derived from points; keep them non-zero
  e.width = Math.abs(x2 - x1) || 1;
  e.height = Math.abs(y2 - y1) || 1;
  return e;
}

/**
 * Estimate rendered text width. CJK glyphs are full-width (~1em) while
 * latin is ~0.6em — using a latin estimate clips Chinese labels in SVG
 * export (the screenshot bug).
 */
export function estimateTextWidth(content: string, size: number): number {
  let w = 0;
  for (const ch of content) {
    const code = ch.codePointAt(0) ?? 0;
    const full =
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0x2000 && code <= 0x206f && ch !== "\u2019"); // general punct incl. CJK quotes
    w += full ? size * 1.02 : size * 0.62;
  }
  return Math.max(28, Math.ceil(w) + 14);
}

/**
 * Text element. When `containerId` is set the text is bound to its
 * container: centered, resized with it, and double-click edits in place.
 */
function text(
  x: number,
  y: number,
  content: string,
  g: string,
  opts: {
    size?: number;
    align?: "center" | "left";
    containerId?: string;
    color?: string;
  } = {},
): El {
  const size = opts.size ?? 15;
  const e = base("text", x, y, estimateTextWidth(content, size), size * 1.45, g);
  e.text = content;
  e.fontSize = size;
  e.fontFamily = 2; // 2 = clean sans (not the hand-drawn Virgil)
  e.textAlign = opts.align ?? "center";
  e.verticalAlign = "middle";
  e.containerId = opts.containerId ?? null;
  e.originalText = content;
  e.lineHeight = 1.25;
  e.strokeColor = opts.color ?? "#1e1e1e";
  e.baseline = size;
  return e;
}

/** Attach a bound text to its container (mutates both). */
function bindText(container: El, textEl: El) {
  container.boundElements = [
    ...(container.boundElements ?? []),
    { id: textEl.id, type: "text" },
  ];
  textEl.containerId = container.id;
  // text must never be narrower than its glyphs or SVG export clips it
  const natural = textEl.width ?? 28;
  textEl.width = Math.max(natural, Math.min(container.width - 8, natural + 24));
  textEl.x = container.x + (container.width - textEl.width) / 2;
  textEl.y = container.y + container.height / 2 - (textEl.height ?? 20) / 2;
  return [container, textEl];
}

/* ==================== ER diagram (Chen + Crow's foot) ==================== */

export function erEntity(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const headerH = 38;
  const attrs = ["主键 PK", "属性 1", "属性 2"];
  const h = headerH + attrs.length * 26 + 10;
  const els: El[] = [rect(x, y, w, h, g, "#e0f2fe", "sharp")];
  // header bar
  els.push(rect(x, y, w, headerH, g, "#bae6fd", "sharp"));
  const name = text(x, y + 8, "实体名 Entity", g, { size: 16 });
  bindText(els[1], name);
  els.push(name);
  attrs.forEach((a, i) => {
    els.push(
      text(x + 12, y + headerH + 8 + i * 26, a, g, { size: 13, align: "left" }),
    );
  });
  return els;
}

export function erWeakEntity(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const headerH = 38;
  const h = 120;
  const els: El[] = [
    rect(x - 5, y - 5, w + 10, h + 10, g, "transparent", "sharp"),
    rect(x, y, w, h, g, "#e0f2fe", "sharp"),
    rect(x, y, w, headerH, g, "#bae6fd", "sharp"),
  ];
  const name = text(x, y + 8, "弱实体 Weak", g, { size: 16 });
  bindText(els[2], name);
  els.push(name);
  els.push(text(x + 12, y + headerH + 8, "识别主键 FK", g, { size: 13, align: "left" }));
  els.push(text(x + 12, y + headerH + 34, "属性 1", g, { size: 13, align: "left" }));
  return els;
}

export function erKeyAttr(x = 80, y = 80): El[] {
  const g = uid();
  const w = 150;
  const h = 56;
  const box = ellipse(x, y, w, h, g);
  const t = text(x, y, "主键属性", g, { size: 14 });
  bindText(box, t);
  // underline the label (Chen notation: key attribute is underlined)
  const ul = line(x + w / 2 - 34, y + h / 2 + 11, x + w / 2 + 34, y + h / 2 + 11, g);
  return [box, t, ul];
}

export function erAttr(x = 80, y = 80): El[] {
  const g = uid();
  const w = 150;
  const h = 56;
  const box = ellipse(x, y, w, h, g);
  const t = text(x, y, "属性", g, { size: 14 });
  bindText(box, t);
  return [box, t];
}

export function erMultivaluedAttr(x = 80, y = 80): El[] {
  const g = uid();
  const w = 150;
  const h = 56;
  const outer = ellipse(x - 4, y - 4, w + 8, h + 8, g);
  const inner = ellipse(x, y, w, h, g);
  const t = text(x, y, "多值属性", g, { size: 13 });
  bindText(inner, t);
  return [outer, inner, t];
}

export function erDerivedAttr(x = 80, y = 80): El[] {
  const g = uid();
  const w = 150;
  const h = 56;
  const box = ellipse(x, y, w, h, g);
  box.strokeStyle = "dashed";
  const t = text(x, y, "派生属性", g, { size: 13 });
  bindText(box, t);
  return [box, t];
}

export function erRelationship(x = 80, y = 80): El[] {
  const g = uid();
  const w = 170;
  const h = 90;
  const box = diamondShape(x, y, w, h, g, "#fef3c7");
  const t = text(x, y + h / 2 - 10, "联系", g, { size: 14 });
  // diamonds can't bind text in Excalidraw — place text centered manually
  t.x = x + w / 2 - 24;
  t.y = y + h / 2 - 10;
  return [box, t];
}

/** Crow's foot relation: solid line with cardinality at BOTH ends. */
export function erCrowFoot(x = 80, y = 140): El[] {
  const g = uid();
  const y2 = y;
  return [
    arrow(x, y2, x + 190, y2, g, {
      start: "crowfoot_one",
      end: "crowfoot_many",
    }),
    text(x - 6, y2 - 30, "1", g, { size: 16 }),
    text(x + 186, y2 - 30, "N", g, { size: 16 }),
  ];
}

/** ER participation: total = double line, partial = single (Chen). */
export function erTotalParticipation(x = 80, y = 140): El[] {
  const g = uid();
  return [
    line(x, y - 3, x + 170, y - 3, g),
    line(x, y + 3, x + 170, y + 3, g),
    text(x + 60, y - 32, "完全参与", g, { size: 12 }),
  ];
}

export function erPartialParticipation(x = 80, y = 140): El[] {
  const g = uid();
  return [
    line(x, y, x + 170, y, g),
    text(x + 55, y - 32, "部分参与", g, { size: 12 }),
  ];
}

/* ==================== UML class diagram ==================== */

export function classBox(x = 80, y = 80): El[] {
  void classBoxSimple;
  return classBoxCustom(x, y, "ClassName", ["+ id: int", "+ name: string"], [
    "+ get(): void",
    "+ set(): void",
  ]);
}

/** Legacy simple class kept for palette previews. */
function classBoxSimple(x = 80, y = 80): El[] {
  const g = uid();
  const w = 230;
  const nameH = 42;
  const attrH = 58;
  const methodH = 58;
  const totalH = nameH + attrH + methodH;
  const els: El[] = [rect(x, y, w, totalH, g, "#ffffff")];
  const nameBox = rect(x, y, w, nameH, g, "#f0fdf4");
  const nameText = text(x, y + 10, "ClassName", g, { size: 17 });
  bindText(nameBox, nameText);
  els.push(nameBox, nameText);
  els.push(line(x, y + nameH, x + w, y + nameH, g));
  els.push(text(x + 12, y + nameH + 10, "+ id: int", g, { size: 13, align: "left" }));
  els.push(text(x + 12, y + nameH + 32, "+ name: string", g, { size: 13, align: "left" }));
  els.push(line(x, y + nameH + attrH, x + w, y + nameH + attrH, g));
  els.push(text(x + 12, y + nameH + attrH + 10, "+ get(): void", g, { size: 13, align: "left" }));
  els.push(text(x + 12, y + nameH + attrH + 32, "+ set(): void", g, { size: 13, align: "left" }));
  return els;
}

export function interfaceBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const h = 120;
  const els: El[] = [rect(x, y, w, h, g, "#ffffff")];
  const tag = text(x, y + 6, "«interface»", g, { size: 12, color: "#64748b" });
  els.push(tag);
  const nameBox = rect(x + 10, y + 26, w - 20, 32, g, "#f0fdf4");
  const nameText = text(x + 10, y + 30, "InterfaceName", g, { size: 16 });
  bindText(nameBox, nameText);
  els.push(nameBox, nameText);
  els.push(line(x, y + 68, x + w, y + 68, g));
  els.push(text(x + 12, y + 80, "+ method(): void", g, { size: 13, align: "left" }));
  return els;
}

export function enumBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 200;
  const h = 110;
  const els: El[] = [rect(x, y, w, h, g, "#ffffff")];
  els.push(text(x, y + 6, "«enumeration»", g, { size: 12, color: "#64748b" }));
  const nameBox = rect(x + 10, y + 24, w - 20, 30, g, "#f0fdf4");
  const nameText = text(x + 10, y + 28, "EnumName", g, { size: 15 });
  bindText(nameBox, nameText);
  els.push(nameBox, nameText);
  els.push(line(x, y + 62, x + w, y + 62, g));
  els.push(text(x + 12, y + 72, "VALUE_A", g, { size: 13, align: "left" }));
  return els;
}

export function noteBox(x = 80, y = 80): El[] {
  const g = uid();
  const w = 220;
  const h = 130;
  const box = rect(x, y, w, h, g, "#fff59d");
  // Bound text fills the note — double-click to edit the whole thing
  const t = text(x + 10, y + 10, "注释说明…", g, { size: 15, align: "left" });
  t.width = w - 20;
  t.height = h - 20;
  t.originalText = "注释说明…";
  bindText(box, t);
  return [box, t];
}

/* ==================== UML relationships (scientifically correct) ====================
 * Inheritance:   solid  + hollow triangle  → parent
 * Realization:   dashed + hollow triangle  → parent (interface)
 * Dependency:    dashed + open arrow       → supplier
 * Association:   solid  + open arrow       → target
 * Composition:   solid  + filled diamond   at whole (composite)
 * Aggregation:   solid  + hollow diamond   at whole
 * Note link:     dashed + no heads
 */

export function inheritance(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, { start: null, end: "triangle_outline" }),
    text(x + 70, y - 28, "继承 extends", g, { size: 12 }),
  ];
}

export function realization(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, {
      start: null,
      end: "triangle_outline",
      dashed: true,
    }),
    text(x + 66, y - 28, "实现 implements", g, { size: 12 }),
  ];
}

export function composition(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, { start: "diamond", end: null }),
    text(x + 40, y - 28, "组合 ◆ 整体—部分", g, { size: 12 }),
  ];
}

export function aggregation(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, { start: "diamond_outline", end: null }),
    text(x + 40, y - 28, "聚合 ◇ 整体—部分", g, { size: 12 }),
  ];
}

export function dependency(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, {
      start: null,
      end: "arrow",
      dashed: true,
    }),
    text(x + 56, y - 28, "依赖 uses", g, { size: 12 }),
  ];
}

export function association(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, { start: null, end: "arrow" }),
    text(x + 48, y - 28, "关联", g, { size: 12 }),
  ];
}

/** UML multiplicity: "1" ---- "0..*" style (labels at both ends). */
export function umlMultiplicity(x = 80, y = 140): El[] {
  const g = uid();
  return [
    line(x, y, x + 190, y, g),
    text(x - 4, y - 26, "1", g, { size: 15 }),
    text(x + 186, y - 26, "0..*", g, { size: 15 }),
    text(x + 70, y + 12, "多重性", g, { size: 11, color: "#64748b" }),
  ];
}

export function noteLink(x = 80, y = 140): El[] {
  const g = uid();
  return [
    line(x, y, x + 150, y, g, true),
    text(x + 50, y - 26, "注释连线", g, { size: 11, color: "#64748b" }),
  ];
}

/* ==================== UML use case ==================== */

export function actor(x = 80, y = 80): El[] {
  const g = uid();
  const h = 118;
  return [
    ellipse(x + 18, y, 28, 28, g),
    line(x + 32, y + 28, x + 32, y + 72, g),
    line(x + 32, y + 40, x + 12, y + 58, g),
    line(x + 32, y + 40, x + 52, y + 58, g),
    line(x + 32, y + 72, x + 14, y + 98, g),
    line(x + 32, y + 72, x + 50, y + 98, g),
    text(x, y + h - 8, "Actor", g, { size: 13 }),
  ];
}

export function useCase(x = 80, y = 80): El[] {
  const g = uid();
  const w = 180;
  const h = 76;
  const box = ellipse(x, y, w, h, g);
  const t = text(x, y, "用例 Use Case", g, { size: 15 });
  bindText(box, t);
  return [box, t];
}

export function systemBoundary(x = 80, y = 80): El[] {
  const g = uid();
  const w = 280;
  const h = 190;
  return [
    rect(x, y, w, h, g, "transparent", "sharp"),
    text(x, y + 8, "系统边界 System", g, { size: 15 }),
  ];
}

/* ==================== Flowchart ==================== */

function labeledRect(
  x: number,
  y: number,
  w: number,
  h: number,
  g: string,
  fill: string,
  label: string,
  round: "round" | "sharp" | "small" = "round",
): El[] {
  const box = rect(x, y, w, h, g, fill, round);
  const t = text(x, y, label, g, { size: 15 });
  bindText(box, t);
  return [box, t];
}

export function flowStart(x = 80, y = 80): El[] {
  return labeledRect(x, y, 160, 58, uid(), "#d1fae5", "开始 / Start");
}

export function flowEnd(x = 80, y = 80): El[] {
  return labeledRect(x, y, 160, 58, uid(), "#fee2e2", "结束 / End");
}

export function flowProcess(x = 80, y = 80): El[] {
  return labeledRect(x, y, 180, 66, uid(), "#e0f2fe", "处理步骤");
}

export function flowDecision(x = 80, y = 80): El[] {
  const g = uid();
  const w = 180;
  const h = 118;
  const box = diamondShape(x, y, w, h, g, "#fef3c7");
  const t = text(x + w / 2 - 28, y + h / 2 - 12, "判断？", g, { size: 15 });
  return [
    box,
    t,
    text(x + 4, y + h / 2 + 16, "是 Y", g, { size: 12, align: "left" }),
    text(x + w - 44, y + h / 2 + 16, "否 N", g, { size: 12, align: "left" }),
  ];
}

export function flowIO(x = 80, y = 80): El[] {
  const g = uid();
  const w = 180;
  const h = 62;
  return [
    rect(x + 16, y, w - 32, h, g, "#ede9fe"),
    line(x + 16, y, x, y + h, g),
    line(x + w - 16, y, x + w, y + h, g),
    line(x, y + h, x + w, y + h, g),
    text(x + w / 2 - 36, y + h / 2 - 10, "输入/输出", g, { size: 14 }),
  ];
}

export function flowDatabase(x = 80, y = 80): El[] {
  const g = uid();
  const w = 140;
  const h = 108;
  return [
    rect(x, y + 16, w, h - 16, g, "#ccfbf1"),
    ellipse(x, y, w, 34, g, "#ccfbf1"),
    text(x + w / 2 - 22, y + h / 2, "数据库", g, { size: 14 }),
  ];
}

export function flowSubprocess(x = 80, y = 80): El[] {
  const g = uid();
  const w = 190;
  const h = 66;
  return [
    rect(x, y, w, h, g, "#e0f2fe"),
    line(x + 16, y, x + 16, y + h, g),
    line(x + w - 16, y, x + w - 16, y + h, g),
    text(x + w / 2 - 30, y + h / 2 - 10, "子流程", g, { size: 15 }),
  ];
}

/* ==================== Common ==================== */

export function stickyNote(x = 80, y = 80): El[] {
  const g = uid();
  const w = 200;
  const h = 150;
  const box = rect(x, y, w, h, g, "#fef08a");
  const t = text(x + 10, y + 10, "便签内容…", g, { size: 15, align: "left" });
  t.width = w - 20;
  t.height = h - 20;
  bindText(box, t);
  return [box, t];
}

export function labelText(x = 80, y = 80): El[] {
  const g = uid();
  return [text(x, y, "文本标注", g, { size: 19, align: "left" })];
}

export function legend(x = 80, y = 80): El[] {
  const g = uid();
  const w = 250;
  const h = 150;
  const els: El[] = [rect(x, y, w, h, g, "#f5f5f4", "sharp")];
  els.push(text(x + 14, y + 12, "图例 Legend", g, { size: 15, align: "left" }));
  els.push(arrow(x + 18, y + 52, x + 78, y + 52, g, { end: "triangle_outline" }));
  els.push(text(x + 90, y + 42, "继承 / 实现", g, { size: 12, align: "left" }));
  els.push(arrow(x + 18, y + 84, x + 78, y + 84, g, { end: "arrow" }));
  els.push(text(x + 90, y + 74, "关联 / 依赖", g, { size: 12, align: "left" }));
  els.push(arrow(x + 18, y + 116, x + 78, y + 116, g, { start: "diamond" }));
  els.push(text(x + 90, y + 106, "组合 / 聚合", g, { size: 12, align: "left" }));
  return els;
}


/* ==================== Sequence diagram (UML) ==================== */

export function seqLifeline(x = 80, y = 60): El[] {
  const g = uid();
  const headW = 140;
  const headH = 40;
  const lineLen = 260;
  const els: El[] = [rect(x, y, headW, headH, g, "#e0f2fe")];
  const name = text(x, y, "对象 / 角色", g, { size: 14 });
  bindText(els[0], name);
  els.push(name);
  // dashed lifeline
  els.push(line(x + headW / 2, y + headH, x + headW / 2, y + headH + lineLen, g, true));
  return els;
}

export function seqActivation(x = 80, y = 120): El[] {
  const g = uid();
  // activation bar: thin vertical rectangle on a lifeline
  return [rect(x, y, 14, 110, g, "#ffffff", "small")];
}

export function seqSyncMessage(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 200, y, g, { start: null, end: "arrow" }),
    text(x + 40, y - 28, "同步消息()", g, { size: 13 }),
  ];
}

export function seqReturnMessage(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 200, y, g, {
      start: null,
      end: "arrow",
      dashed: true,
    }),
    text(x + 50, y - 28, "返回消息", g, { size: 13 }),
  ];
}

export function seqCreateMessage(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 200, y + 40, g, {
      start: null,
      end: "triangle_outline",
    }),
    text(x + 48, y + 6, "«create»", g, { size: 12 }),
  ];
}

export function seqDestroyMessage(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 200, y, g, { start: null, end: "bar" }),
    text(x + 52, y - 28, "«destroy»", g, { size: 12 }),
  ];
}

export function seqFrame(x = 80, y = 60): El[] {
  const g = uid();
  const w = 320;
  const h = 220;
  return [
    rect(x, y, w, h, g, "transparent", "sharp"),
    rect(x, y, 130, 32, g, "#f5f5f4", "sharp"),
    text(x + 8, y + 6, "loop / alt 框架", g, { size: 13, align: "left" }),
  ];
}

/* ==================== Activity diagram (UML) ==================== */

export function actStart(x = 80, y = 80): El[] {
  const g = uid();
  // filled circle = initial node
  const c = ellipse(x, y, 36, 36, g, "#1e1e1e");
  c.strokeColor = "#1e1e1e";
  return [c];
}

export function actEnd(x = 80, y = 80): El[] {
  const g = uid();
  // final node: ring with solid center
  const outer = ellipse(x, y, 44, 44, g);
  const inner = ellipse(x + 12, y + 12, 20, 20, g, "#1e1e1e");
  return [outer, inner];
}

export function actAction(x = 80, y = 80): El[] {
  return labeledRect(x, y, 180, 62, uid(), "#e0f2fe", "动作 Action", "round");
}

export function actFork(x = 80, y = 80): El[] {
  const g = uid();
  // fork / join: thick horizontal bar
  const bar = rect(x, y, 220, 8, g, "#1e1e1e", "small");
  bar.strokeWidth = 1;
  return [bar];
}

export function actSwimlane(x = 80, y = 60): El[] {
  const g = uid();
  const w = 220;
  const h = 300;
  return [
    rect(x, y, w, h, g, "transparent", "sharp"),
    rect(x, y, w, 40, g, "#f5f5f4", "sharp"),
    text(x, y + 8, "泳道 / 部门", g, { size: 14 }),
    line(x + w, y, x + w, y + h, g),
  ];
}

export function actObjectNode(x = 80, y = 80): El[] {
  return labeledRect(x, y, 170, 58, uid(), "#ffffff", "[对象: 类型]", "sharp");
}

export function actDecision(x = 80, y = 80): El[] {
  return flowDecision(x, y);
}

/* ==================== Package diagram (UML) ==================== */

export function umlPackage(x = 80, y = 80): El[] {
  const g = uid();
  const w = 240;
  const h = 150;
  const tabW = 110;
  const tabH = 30;
  const els: El[] = [
    rect(x, y, w, h, g, "#ffffff"),
    // folder tab on top
    rect(x + 4, y - tabH + 4, tabW, tabH, g, "#ffffff"),
    line(x + 4, y + 4, x + tabW + 4, y + 4, g),
  ];
  const name = text(x + w / 2 - 40, y + h / 2 - 10, "包名", g, { size: 16 });
  els.push(name);
  return els;
}

export function umlNestedPackage(x = 80, y = 80): El[] {
  const g = uid();
  const w = 260;
  const h = 190;
  const els: El[] = [
    rect(x, y, w, h, g, "#ffffff"),
    rect(x + 6, y - 26, 110, 26, g, "#ffffff"),
  ];
  els.push(text(x + w / 2 - 40, y + 16, "外层包", g, { size: 15 }));
  els.push(rect(x + 24, y + 50, w - 48, h - 74, g, "#f5f5f4"));
  els.push(text(x + w / 2 - 30, y + h / 2, "内层包", g, { size: 14 }));
  return els;
}

export function packageImport(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, {
      start: null,
      end: "arrow",
      dashed: true,
    }),
    text(x + 46, y - 28, "«import»", g, { size: 12 }),
  ];
}

export function packageMerge(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, {
      start: null,
      end: "triangle_outline",
      dashed: true,
    }),
    text(x + 42, y - 28, "«merge»", g, { size: 12 }),
  ];
}

export function packageAccess(x = 80, y = 140): El[] {
  const g = uid();
  return [
    arrow(x, y, x + 190, y, g, {
      start: "circle_outline",
      end: "arrow",
      dashed: true,
    }),
    text(x + 44, y - 28, "«access»", g, { size: 12 }),
  ];
}

/* ==================== palette registry ==================== */

export interface PaletteItem {
  id: string;
  labelKey: string;
  preview: string;
  build: (x: number, y: number) => El[];
  /** True when the item should open a quick-edit dialog first (class box). */
  needsEdit?: "class";
}

export interface PaletteGroup {
  id: string;
  titleKey: string;
  items: PaletteItem[];
}

export const PALETTE_GROUPS: PaletteGroup[] = [
  {
    id: "common",
    titleKey: "palette.common",
    items: [
      { id: "sticky", labelKey: "palette.sticky", preview: "🗒", build: stickyNote },
      { id: "label", labelKey: "palette.label", preview: "T", build: labelText },
      { id: "legend", labelKey: "palette.legend", preview: "❑", build: legend },
    ],
  },
  {
    id: "umlClass",
    titleKey: "palette.umlClass",
    items: [
      { id: "class", labelKey: "palette.class", preview: "▢", build: classBox, needsEdit: "class" },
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
      { id: "realize", labelKey: "palette.realization", preview: "△╌", build: realization },
      { id: "compose", labelKey: "palette.composition", preview: "◆—", build: composition },
      { id: "aggreg", labelKey: "palette.aggregation", preview: "◇—", build: aggregation },
      { id: "depend", labelKey: "palette.dependency", preview: "⇢", build: dependency },
      { id: "assoc", labelKey: "palette.association", preview: "→", build: association },
      { id: "multi", labelKey: "palette.multiplicity", preview: "1—*", build: umlMultiplicity },
      { id: "notelink", labelKey: "palette.noteLink", preview: "- -", build: noteLink },
    ],
  },
  {
    id: "er",
    titleKey: "palette.er",
    items: [
      { id: "erentity", labelKey: "palette.erEntity", preview: "▭", build: erEntity },
      { id: "erweak", labelKey: "palette.erWeakEntity", preview: "▣", build: erWeakEntity },
      { id: "erkey", labelKey: "palette.erKeyAttr", preview: "◯̲", build: erKeyAttr },
      { id: "erattr", labelKey: "palette.erAttr", preview: "◯", build: erAttr },
      { id: "ermulti", labelKey: "palette.erMultivalued", preview: "◎", build: erMultivaluedAttr },
      { id: "erderived", labelKey: "palette.erDerived", preview: "◌", build: erDerivedAttr },
      { id: "errel", labelKey: "palette.erRelationship", preview: "◇", build: erRelationship },
      { id: "ercrow", labelKey: "palette.erCrowFoot", preview: "1—<", build: erCrowFoot },
      { id: "ertotal", labelKey: "palette.erTotal", preview: "═", build: erTotalParticipation },
      { id: "erpartial", labelKey: "palette.erPartial", preview: "─", build: erPartialParticipation },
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
    id: "sequence",
    titleKey: "palette.sequence",
    items: [
      { id: "seqlife", labelKey: "palette.seqLifeline", preview: "▢┆", build: seqLifeline },
      { id: "seqact", labelKey: "palette.seqActivation", preview: "▐", build: seqActivation },
      { id: "seqsync", labelKey: "palette.seqSync", preview: "→", build: seqSyncMessage },
      { id: "seqret", labelKey: "palette.seqReturn", preview: "⇢", build: seqReturnMessage },
      { id: "seqcreate", labelKey: "palette.seqCreate", preview: "▷", build: seqCreateMessage },
      { id: "seqdestroy", labelKey: "palette.seqDestroy", preview: "⊢", build: seqDestroyMessage },
      { id: "seqframe", labelKey: "palette.seqFrame", preview: "▣", build: seqFrame },
    ],
  },
  {
    id: "activity",
    titleKey: "palette.activity",
    items: [
      { id: "actstart", labelKey: "palette.actStart", preview: "●", build: actStart },
      { id: "actend", labelKey: "palette.actEnd", preview: "◉", build: actEnd },
      { id: "actaction", labelKey: "palette.actAction", preview: "▢", build: actAction },
      { id: "actfork", labelKey: "palette.actFork", preview: "━", build: actFork },
      { id: "actdecision", labelKey: "palette.actDecision", preview: "◇", build: actDecision },
      { id: "actobject", labelKey: "palette.actObject", preview: "▤", build: actObjectNode },
      { id: "actswimlane", labelKey: "palette.actSwimlane", preview: "▥", build: actSwimlane },
    ],
  },
  {
    id: "package",
    titleKey: "palette.package",
    items: [
      { id: "pkg", labelKey: "palette.umlPackage", preview: "▢", build: umlPackage },
      { id: "pkgnested", labelKey: "palette.nestedPackage", preview: "▣", build: umlNestedPackage },
      { id: "pkgimport", labelKey: "palette.packageImport", preview: "⇢", build: packageImport },
      { id: "pkgmerge", labelKey: "palette.packageMerge", preview: "▷", build: packageMerge },
      { id: "pkgaccess", labelKey: "palette.packageAccess", preview: "◌→", build: packageAccess },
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
];

let dropOffset = 0;
export function nextDropPosition(): { x: number; y: number } {
  dropOffset = (dropOffset + 1) % 6;
  return { x: 90 + dropOffset * 30, y: 90 + dropOffset * 30 };
}

/** Build a class box from user-entered name / attributes / methods. */
export function classBoxCustom(
  x: number,
  y: number,
  name: string,
  attributes: string[],
  methods: string[],
): El[] {
  const g = uid();
  const w = 250;
  const nameH = 42;
  const attrH = Math.max(44, attributes.length * 22 + 12);
  const methodH = Math.max(44, methods.length * 22 + 12);
  const totalH = nameH + attrH + methodH;
  const els: El[] = [rect(x, y, w, totalH, g, "#ffffff")];
  // Stamp the authoring spec so double-click can re-open the editor.
  els[0].customData = {
    type: "uml-class",
    spec: { name, attributes, methods },
  };
  const nameBox = rect(x, y, w, nameH, g, "#f0fdf4");
  const nameText = text(x, y + 10, name || "ClassName", g, { size: 17 });
  bindText(nameBox, nameText);
  els.push(nameBox, nameText);
  els.push(line(x, y + nameH, x + w, y + nameH, g));
  attributes.forEach((a, i) => {
    els.push(text(x + 12, y + nameH + 8 + i * 22, a, g, { size: 13, align: "left" }));
  });
  els.push(line(x, y + nameH + attrH, x + w, y + nameH + attrH, g));
  methods.forEach((m, i) => {
    els.push(
      text(x + 12, y + nameH + attrH + 8 + i * 22, m, g, { size: 13, align: "left" }),
    );
  });
  return els;
}
