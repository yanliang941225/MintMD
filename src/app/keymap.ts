/**
 * Data-driven keyboard shortcuts.
 *
 * Every user-visible command is an `Action` with a default binding and a
 * `run()` callback. Users override bindings in Settings; overrides persist
 * in the settings store. Adding a new shortcut = adding one action entry.
 */

export type Binding = string; // e.g. "Mod+Shift+P", "Alt+Shift+5", "F8"

export interface ShortcutAction {
  id: string;
  label: string;
  group: string;
  defaultBinding: Binding | null; // null = no default, still bindable
  run: () => void;
}

export interface KeymapMatcher {
  /** Binding currently in effect (default + override). */
  bindingFor(id: string): Binding | null;
  /** Human label like "⌘⇧P" / "Ctrl+Shift+P". */
  displayFor(id: string): string;
  /** All actions, grouped. */
  groups(): { group: string; actions: ShortcutAction[] }[];
  get(id: string): ShortcutAction | undefined;
}

function detectMac(): boolean {
  try {
    const nav = (globalThis as { navigator?: { platform?: string; userAgent?: string } })
      .navigator;
    if (!nav) return false;
    return /Mac|iPhone|iPad/.test(nav.platform || nav.userAgent || "");
  } catch {
    return false;
  }
}

const IS_MAC = detectMac();

export function isMacPlatform(): boolean {
  return IS_MAC;
}

/* ---------------- event <-> binding ---------------- */

export function eventToBinding(e: KeyboardEvent): Binding {
  const parts: string[] = [];
  const mod = IS_MAC ? e.metaKey : e.ctrlKey;
  const otherCtrl = IS_MAC ? e.ctrlKey : e.metaKey;
  if (mod) parts.push("Mod");
  if (otherCtrl) parts.push(IS_MAC ? "Ctrl" : "Meta");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");

  let key = e.key;
  if (key === " ") key = "Space";
  else if (key.length === 1) key = key.toUpperCase();
  // Normalize letter keys for layout-independent matching
  if (/^[a-z]$/i.test(e.code.replace("Key", ""))) {
    key = e.code.replace("Key", "").toUpperCase();
  } else if (e.code.startsWith("Digit")) {
    key = e.code.slice(5);
  } else if (e.code.startsWith("Arrow")) {
    key = e.code; // ArrowUp …
  } else if (/^F\d{1,2}$/.test(e.key)) {
    key = e.key.toUpperCase();
  } else if (key === "Escape") {
    key = "Esc";
  } else if (key === "Backspace") {
    key = "Backspace";
  } else if (key === "Delete") {
    key = "Delete";
  }
  parts.push(key);
  return parts.join("+");
}

export function normalizeBinding(raw: string): Binding {
  return raw
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const low = p.toLowerCase();
      if (low === "cmd" || low === "meta" || low === "ctrl") return "Mod";
      if (low === "control") return "Ctrl";
      if (low === "option" || low === "opt" || low === "alt") return "Alt";
      if (low === "shift") return "Shift";
      if (low === "esc") return "Esc";
      if (p.length === 1) return p.toUpperCase();
      return p;
    })
    .join("+");
}

/** Compare two bindings ignoring modifier order. */
export function bindingsEqual(a: Binding, b: Binding): boolean {
  const sort = (s: string) =>
    normalizeBinding(s).split("+").sort().join("+");
  return sort(a) === sort(b);
}

/* ---------------- display ---------------- */

const KEY_DISPLAY: Record<string, string> = {
  Mod: "⌘",
  Ctrl: "⌃",
  Meta: "⌘",
  Alt: "⌥",
  Shift: "⇧",
  Esc: "Esc",
  Space: "Space",
  Enter: "↵",
  Backspace: "⌫",
  Delete: "⌦",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

export function displayBinding(binding: Binding | null): string {
  if (!binding) return "";
  const parts = normalizeBinding(binding).split("+");
  return parts
    .map((p) => {
      if (!IS_MAC) {
        // Windows/Linux use text modifier names, not mac glyphs
        if (p === "Mod") return "Ctrl";
        if (p === "Meta") return "Win";
        return p;
      }
      return KEY_DISPLAY[p] ?? p;
    })
    .join(IS_MAC ? "" : "+");
}

/** Human display for an action's effective binding (default + overrides). */
export function actionDisplay(
  id: string,
  overrides: KeymapOverrides = {},
): string {
  const a = actions.get(id);
  if (!a) return "";
  const effective = id in overrides ? overrides[id] : a.defaultBinding;
  return displayBinding(effective);
}

/* ---------------- registry ---------------- */

const actions = new Map<string, ShortcutAction>();

export function registerActions(list: ShortcutAction[]): void {
  for (const a of list) {
    actions.set(a.id, a);
  }
}

export function allActions(): ShortcutAction[] {
  return [...actions.values()];
}

export function getAction(id: string): ShortcutAction | undefined {
  return actions.get(id);
}

export interface KeymapOverrides {
  [actionId: string]: Binding | null;
}

export function createMatcher(overrides: KeymapOverrides): KeymapMatcher {
  return {
    bindingFor(id) {
      const a = actions.get(id);
      if (!a) return null;
      if (id in overrides) return overrides[id];
      return a.defaultBinding;
    },
    displayFor(id) {
      return displayBinding(this.bindingFor(id));
    },
    groups() {
      const map = new Map<string, ShortcutAction[]>();
      for (const a of actions.values()) {
        const list = map.get(a.group) ?? [];
        list.push(a);
        map.set(a.group, list);
      }
      return [...map.entries()].map(([group, list]) => ({ group, actions: list }));
    },
    get: (id) => actions.get(id),
  };
}

/** Find the action whose current binding matches this event. */
export function matchEvent(
  e: KeyboardEvent,
  overrides: KeymapOverrides,
): ShortcutAction | null {
  const pressed = eventToBinding(e);
  for (const a of actions.values()) {
    const effective = a.id in overrides ? overrides[a.id] : a.defaultBinding;
    if (!effective) continue;
    if (bindingsEqual(pressed, effective)) return a;
  }
  return null;
}

/** Binding currently assigned to some *other* action (for conflict UI). */
export function findConflict(
  binding: Binding,
  exceptId: string,
  overrides: KeymapOverrides,
): ShortcutAction | null {
  for (const a of actions.values()) {
    if (a.id === exceptId) continue;
    const effective = a.id in overrides ? overrides[a.id] : a.defaultBinding;
    if (effective && bindingsEqual(binding, effective)) return a;
  }
  return null;
}
