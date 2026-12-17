/**
 * Unified SVG icon set — 24×24 viewBox, 1.75 stroke, round caps.
 * Every icon is designed to read at 16–20px. Use via <Icon name="save" />.
 */

export type IconName =
  | "undo"
  | "redo"
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "code"
  | "highlight"
  | "link"
  | "image"
  | "table"
  | "divider"
  | "formula"
  | "formulaBlock"
  | "listBullet"
  | "listOrdered"
  | "listTask"
  | "quote"
  | "codeBlock"
  | "fileNew"
  | "fileOpen"
  | "save"
  | "export"
  | "folder"
  | "outline"
  | "search"
  | "replace"
  | "settings"
  | "sun"
  | "moon"
  | "eye"
  | "focus"
  | "typewriter"
  | "sidebar"
  | "toolbar"
  | "ai"
  | "close"
  | "chevronLeft"
  | "chevronDown"
  | "chevronUp"
  | "chevronRight"
  | "collapseAll"
  | "expandAll"
  | "copy"
  | "delete"
  | "edit"
  | "trash"
  | "refresh"
  | "plus"
  | "webClip"
  | "chart"
  | "crop"
  | "draw"
  | "eraser"
  | "rotateLeft"
  | "rotateRight"
  | "flipH"
  | "flipV"
  | "check"
  | "more"
  | "panelLeft"
  | "panelRight"
  | "target"
  | "shield"
  | "text"
  | "calendar"
  | "help"
  | "globe"
  | "stop";

const P: Record<IconName, string> = {
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/>',
  bold: '<path d="M6 4h8a4 4 0 0 1 0 8H6z"/><path d="M6 12h9a4 4 0 0 1 0 8H6z"/>',
  italic: '<path d="M19 4h-9"/><path d="M14 20H5"/><path d="M15 4 9 20"/>',
  underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><path d="M4 20h16"/>',
  strike: '<path d="M16 4H9a3 3 0 0 0-2.8 4"/><path d="M14 12a4 4 0 0 1 1.8 7.6"/><path d="M4 12h16"/>',
  code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  highlight: '<path d="m9 11-6 6v3h3l6-6"/><path d="m13 9 4-4 4 4-4 4"/><path d="M4 21h16"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.7"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
  divider: '<path d="M4 12h16"/><path d="M7 8h.01"/><path d="M17 8h.01"/><path d="M7 16h.01"/><path d="M17 16h.01"/>',
  formula: '<path d="M7 20h6a3 3 0 0 0 0-6H7l6-8"/><path d="M4 4h2"/><path d="M18 6l2 2-2 2"/>',
  formulaBlock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 16h5a2.5 2.5 0 0 0 0-5H8l5-6"/>',
  listBullet: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  listOrdered: '<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  listTask: '<rect x="3" y="4" width="6" height="6" rx="1.5"/><path d="m4.5 7.2 1.2 1.2 2.5-2.5"/><rect x="3" y="14" width="6" height="6" rx="1.5"/><path d="M12 7h9"/><path d="M12 17h9"/>',
  quote: '<path d="M6 15h3a2 2 0 0 0 2-2V8H8a3 3 0 0 0-3 3v2a2 2 0 0 0 1 2z"/><path d="M15 15h3a2 2 0 0 0 2-2V8h-3a3 3 0 0 0-3 3v2a2 2 0 0 0 1 2z"/>',
  codeBlock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m9 10-2 2 2 2"/><path d="m15 10 2 2-2 2"/>',
  fileNew: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M12 12v5"/><path d="M9.5 14.5h5"/>',
  fileOpen: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>',
  export: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  folder: '<path d="M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2z"/>',
  outline: '<path d="M8 6h13"/><path d="M8 12h9"/><path d="M8 18h5"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  replace: '<path d="M14 4h4v4"/><path d="M20 4 8 16"/><path d="M8 20H4v-4"/><path d="m4 20 6-6"/><path d="M14 20h6v-6"/>',
  // classic cogwheel — distinct from the sun (circle + rays)
  settings:
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  focus: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M2 12h2"/><path d="M20 12h2"/>',
  typewriter: '<rect x="2" y="14" width="20" height="6" rx="2"/><path d="M6 14V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6"/><path d="M8 20v1"/><path d="M16 20v1"/><path d="M12 6V3"/>',
  sidebar: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  toolbar: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M8 5.5h.01"/><path d="M12 5.5h.01"/>',
  ai: '<path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.9z"/><path d="M19 15l.9 2.3L22 18l-2.1.8L19 21l-.9-2.2L16 18l2.1-.7z"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronUp: '<path d="m18 15-6-6-6 6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  collapseAll: '<path d="m7 12 5-5 5 5"/><path d="m7 19 5-5 5 5"/>',
  expandAll: '<path d="m7 5 5 5 5-5"/><path d="m7 12 5 5 5-5"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  delete: '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
  edit: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  webClip: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/>',
  chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  draw: '<path d="m9.1 11.6 6.4-6.4 2.9 2.9-6.4 6.4z"/><path d="m4 20 4.1-1 10-10-3.1-3.1-10 10z"/><path d="M2 22h4"/>',
  eraser: '<path d="m19 20-8.5.001L4 13.5 12.5 5a2.1 2.1 0 0 1 3 0l4 4a2.1 2.1 0 0 1 0 3L12 20"/><path d="M2 22h12"/>',
  // rotate: near-full circular arrow (distinct from undo/redo's open arcs)
  rotateLeft: '<path d="M4 8a8.5 8.5 0 1 1-1.2 5"/><path d="M4 3v5h5"/>',
  rotateRight: '<path d="M20 8a8.5 8.5 0 1 0 1.2 5"/><path d="M20 3v5h-5"/>',
  // flip: axis + mirrored triangles (mirror metaphor, not arrows-around-a-line)
  flipH: '<path d="M12 2v20" stroke-dasharray="3 2"/><path d="M9 6 3 12l6 6z" fill="currentColor" opacity="0.25"/><path d="M15 6l6 6-6 6z"/>',
  flipV: '<path d="M2 12h20" stroke-dasharray="3 2"/><path d="M6 9 12 3l6 6z" fill="currentColor" opacity="0.25"/><path d="M6 15l6 6 6-6z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  more: '<circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>',
  panelLeft: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  panelRight: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M2 12h2"/><path d="M20 12h2"/>',
  // shield = permissions / authorization (distinct from the gear = settings)
  shield:
    '<path d="M12 2 4 5v6c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/>',
  // paragraph glyph: text lines
  text: '<path d="M4 6h16"/><path d="M4 11h16"/><path d="M4 16h10"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 3v4"/><path d="M16 3v4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9.2a2.8 2.8 0 1 1 4 3.7c-.8.5-1.2 1-1.2 1.8"/><path d="M12 18h.01"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  // globe = web clipper (capture a page from the internet)
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 4 9 15 15 0 0 1-4 9 15 15 0 0 1-4-9 15 15 0 0 1 4-9z"/>',
};

export interface IconProps {
  name: IconName;
  /** Rendered pixel size (default 18). */
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 18, className, strokeWidth = 1.75 }: IconProps) {
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: P[name] }}
    />
  );
}

/** Letter-style marks (B/I/U) share the same box as icons. */
export function TextMark({
  kind,
  size = 18,
}: {
  kind: "bold" | "italic" | "underline" | "strike";
  size?: number;
}) {
  const style: React.CSSProperties = {
    width: size,
    height: size,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: size * 0.72,
    lineHeight: 1,
    fontWeight: kind === "bold" ? 750 : 650,
    fontStyle: kind === "italic" ? "italic" : "normal",
    textDecoration:
      kind === "underline"
        ? "underline"
        : kind === "strike"
          ? "line-through"
          : undefined,
  };
  const label =
    kind === "bold" ? "B" : kind === "italic" ? "I" : kind === "underline" ? "U" : "S";
  return <span style={style}>{label}</span>;
}
