/**
 * Tiny SVG previews for the shape palette — one visual language with the
 * app's stroke icon style (1.6 stroke, round caps, currentColor).
 */

export type PreviewKind =
  | "rect"
  | "ellipse"
  | "diamond"
  | "triangle"
  | "line"
  | "arrow"
  | "arrowBoth"
  | "elbow"
  | "class"
  | "interface"
  | "enum"
  | "note"
  | "sticky"
  | "text"
  | "legend"
  | "actor"
  | "usecase"
  | "boundary"
  | "entity"
  | "weakentity"
  | "attr"
  | "attrKey"
  | "attrMulti"
  | "attrDerived"
  | "relation"
  | "crowfoot"
  | "total"
  | "partial"
  | "lifeline"
  | "activation"
  | "msg"
  | "msgReturn"
  | "msgCreate"
  | "msgDestroy"
  | "frame"
  | "startDot"
  | "endDot"
  | "action"
  | "fork"
  | "object"
  | "swimlane"
  | "package"
  | "packageNested"
  | "import"
  | "inherit"
  | "realize"
  | "compose"
  | "aggregate"
  | "depend"
  | "assoc"
  | "multiplicity"
  | "notelink"
  | "flowStart"
  | "flowEnd"
  | "flowProcess"
  | "flowDecision"
  | "flowIO"
  | "flowDb"
  | "flowSub";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.6 } as const;

function path(d: string, extra?: Record<string, string>) {
  return `<path d="${d}" ${Object.entries({ ...S, ...extra })
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ")} />`;
}

function rect(x: number, y: number, w: number, h: number, rx = 2) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="none" stroke="currentColor" stroke-width="1.6" />`;
}

function ell(cx: number, cy: number, rx: number, ry: number) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="currentColor" stroke-width="1.6" />`;
}

function diamond() {
  return path("M14 2 L26 11 L14 20 L2 11 Z");
}

function arrowLine(x1: number, y1: number, x2: number, y2: number, start = false, end = true) {
  let s = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />`;
  if (end) s += path(`M${x2 - 4} ${y2 - 3} L${x2} ${y2} L${x2 - 4} ${y2 + 3}`);
  if (start) s += path(`M${x1 + 4} ${y1 - 3} L${x1} ${y1} L${x1 + 4} ${y1 + 3}`);
  return s;
}

const PREVIEWS: Record<PreviewKind, string> = {
  rect: rect(2, 4, 24, 14),
  ellipse: ell(14, 11, 12, 8),
  diamond: diamond(),
  triangle: path("M14 3 L25 19 L3 19 Z"),
  line: `<line x1="3" y1="11" x2="25" y2="11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />`,
  arrow: arrowLine(3, 11, 25, 11),
  arrowBoth: arrowLine(3, 11, 25, 11, true, true),
  elbow: path("M3 5 H14 V17 H25") + path("M21 14 L25 17 L21 20"),
  class: rect(2, 2, 24, 18) + path("M2 8 H26") + path("M2 14 H26"),
  interface: rect(2, 4, 24, 14) + path("M6 8 H22"),
  enum: rect(2, 3, 24, 16) + path("M2 9 H26"),
  note: path("M4 3 H18 L24 9 V19 H4 Z") + path("M18 3 V9 H24") + path("M8 12 H20") + path("M8 15 H17"),
  sticky: `<rect x="3" y="3" width="22" height="16" rx="1" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="1.6" />`,
  text: path("M6 5 H22") + path("M14 5 V18") + path("M10 18 H18"),
  legend: rect(2, 3, 24, 16) + path("M6 8 H12") + path("M6 13 H12"),
  actor:
    ell(14, 5, 3, 3) +
    path("M14 8 V14") +
    path("M14 10 L9 13") +
    path("M14 10 L19 13") +
    path("M14 14 L10 19") +
    path("M14 14 L18 19"),
  usecase: ell(14, 11, 13, 8),
  boundary: rect(1, 2, 26, 18, 0) + path("M6 2 V20"),
  entity: rect(2, 3, 24, 16, 0) + path("M2 9 H26"),
  weakentity: rect(1, 2, 26, 18, 0) + rect(3, 4, 22, 14, 0),
  attr: ell(14, 11, 11, 6),
  attrKey: ell(14, 11, 11, 6) + path("M8 14 H20"),
  attrMulti: ell(14, 11, 11, 6) + ell(14, 11, 8, 4),
  attrDerived: ell(14, 11, 11, 6) + path("M8 11 H20", { strokeDasharray: "2 2" }),
  relation: diamond(),
  crowfoot: arrowLine(3, 11, 25, 11, true, true),
  total: path("M3 8 H25") + path("M3 13 H25"),
  partial: path("M3 11 H25"),
  lifeline: rect(5, 2, 18, 8) + path("M14 10 V20", { strokeDasharray: "2 2" }),
  activation: `<rect x="11" y="3" width="5" height="16" rx="1" fill="currentColor" opacity="0.2" stroke="currentColor" stroke-width="1.6" />`,
  msg: arrowLine(3, 11, 25, 11),
  msgReturn: `<line x1="3" y1="11" x2="25" y2="11" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" stroke-linecap="round" />` + path("M21 8 L25 11 L21 14"),
  msgCreate: path("M3 15 L25 5") + path("M20 4 L25 5 L21 9"),
  msgDestroy: arrowLine(3, 11, 25, 11) + path("M25 5 V17"),
  frame: rect(1, 3, 26, 16, 0) + rect(1, 3, 12, 5, 0),
  startDot: `<circle cx="14" cy="11" r="6" fill="currentColor" />`,
  endDot: `<circle cx="14" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.6" /><circle cx="14" cy="11" r="3.5" fill="currentColor" />`,
  action: rect(1, 5, 26, 12, 5),
  fork: `<rect x="2" y="9" width="24" height="4" rx="1" fill="currentColor" />`,
  object: rect(3, 6, 22, 10, 0),
  swimlane: rect(2, 2, 24, 18, 0) + path("M2 8 H26") + path("M14 8 V20"),
  package: path("M3 7 H11 V4 H18 V7 H25 V20 H3 Z"),
  packageNested: path("M2 8 H10 V5 H16 V8 H26 V21 H2 Z") + rect(6, 11, 14, 7, 0),
  import: `<line x1="3" y1="11" x2="25" y2="11" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" />` + path("M21 8 L25 11 L21 14"),
  inherit: arrowLine(3, 11, 25, 11),
  realize: `<line x1="3" y1="11" x2="25" y2="11" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" />` + path("M21 7 L25 11 L21 15") + path("M21 7 L18 11 L21 15", { strokeWidth: "1.2" }),
  compose: path("M5 11 L11 7 L14 11 L11 15 Z", { fill: "currentColor" }) + arrowLine(14, 11, 25, 11),
  aggregate: path("M5 11 L11 7 L14 11 L11 15 Z") + arrowLine(14, 11, 25, 11),
  depend: `<line x1="3" y1="11" x2="25" y2="11" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" />` + path("M21 8 L25 11 L21 14"),
  assoc: arrowLine(3, 11, 25, 11),
  multiplicity: path("M3 11 H25") + path("M3 6 V16") + path("M25 6 V16"),
  notelink: `<line x1="3" y1="11" x2="25" y2="11" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2" />`,
  flowStart: rect(1, 5, 26, 12, 6),
  flowEnd: rect(1, 5, 26, 12, 6) + path("M5 11 H23", { strokeWidth: "3" }),
  flowProcess: rect(1, 4, 26, 14, 1),
  flowDecision: diamond(),
  flowIO: path("M6 5 H27 L22 17 H1 Z"),
  flowDb: path("M5 7 H23 V18 H5 Z") + path("M5 7 A9 3.5 0 0 1 23 7"),
  flowSub: rect(1, 4, 26, 14, 1) + path("M5 4 V18") + path("M23 4 V18"),
};

export function ShapePreview({ kind }: { kind: string }) {
  const body = PREVIEWS[kind as PreviewKind] ?? PREVIEWS.rect;
  return (
    <svg
      className="shape-cell-glyph"
      width="28"
      height="22"
      viewBox="0 0 28 22"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}
