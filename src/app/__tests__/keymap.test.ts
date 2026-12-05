import { beforeEach, describe, expect, it } from "vitest";
import {
  bindingsEqual,
  createMatcher,
  displayBinding,
  eventToBinding,
  findConflict,
  matchEvent,
  normalizeBinding,
  registerActions,
} from "../keymap";
import { ACTION_SPECS, specToAction } from "../action-specs";

function key(
  init: Partial<KeyboardEventInit> & { key: string; mod?: boolean },
): KeyboardEvent {
  // Vitest runs in node — build a plain event-like object with the
  // fields eventToBinding actually reads. `mod: true` sets whichever
  // physical modifier maps to "Mod" on the current platform.
  const code =
    init.code ??
    (/^[a-z]$/i.test(init.key)
      ? `Key${init.key.toUpperCase()}`
      : /^\d$/.test(init.key)
        ? `Digit${init.key}`
        : init.key);
  const nav = (globalThis as { navigator?: { platform?: string; userAgent?: string } })
    .navigator;
  const isMac = /Mac|iPhone|iPad/.test(nav?.platform || nav?.userAgent || "");
  const wantMod = (init as { mod?: boolean }).mod;
  return {
    key: init.key,
    code,
    ctrlKey: wantMod ? !isMac : !!init.ctrlKey,
    metaKey: wantMod ? isMac : !!init.metaKey,
    altKey: !!init.altKey,
    shiftKey: !!init.shiftKey,
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  } as unknown as KeyboardEvent;
}

describe("binding normalization", () => {
  it("normalizes aliases", () => {
    expect(normalizeBinding("cmd+shift+p")).toBe("Mod+Shift+P");
    expect(normalizeBinding("Ctrl+Shift+K")).toBe("Mod+Shift+K");
    expect(normalizeBinding("alt+shift+5")).toBe("Alt+Shift+5");
    expect(normalizeBinding("esc")).toBe("Esc");
  });

  it("compares bindings regardless of modifier order", () => {
    expect(bindingsEqual("Mod+Shift+P", "Shift+Mod+P")).toBe(true);
    expect(bindingsEqual("Mod+P", "Mod+Shift+P")).toBe(false);
  });

  it("displays mac-style glyphs", () => {
    const s = displayBinding("Mod+Shift+P");
    expect(s.includes("P")).toBe(true);
    // mac: no + separators; non-mac: Ctrl+Shift+P
    expect(s === "⌘⇧P" || s === "Ctrl+Shift+P").toBe(true);
  });
});

describe("eventToBinding", () => {
  it("maps Mod+letter", () => {
    const b = eventToBinding(key({ key: "b", mod: true }));
    expect(bindingsEqual(b, "Mod+B")).toBe(true);
  });

  it("maps Alt+Shift+digit", () => {
    const b = eventToBinding(
      key({ key: "5", altKey: true, shiftKey: true, code: "Digit5" }),
    );
    expect(bindingsEqual(b, "Alt+Shift+5")).toBe(true);
  });

  it("maps function keys without modifiers", () => {
    const b = eventToBinding(key({ key: "F8", code: "F8" }));
    expect(bindingsEqual(b, "F8")).toBe(true);
  });
});

describe("registry and matching", () => {
  beforeEach(() => {
    registerActions(ACTION_SPECS.map((s) => specToAction(s, () => undefined)));
  });

  it("ships heading bindings that browsers don't reserve", () => {
    const m = createMatcher({});
    expect(m.bindingFor("block.h1")).toBe("Mod+Alt+1");
    expect(m.bindingFor("block.h6")).toBe("Mod+Alt+6");
    expect(m.bindingFor("block.paragraph")).toBe("Mod+Alt+0");
  });

  it("matches an event to its action and honors overrides", () => {
    const ev = key({ key: "1", mod: true, code: "Digit1", altKey: true });
    expect(matchEvent(ev, {})?.id).toBe("block.h1");
    expect(matchEvent(ev, { "block.h1": null })?.id).toBeUndefined();

    const custom = key({ key: "9", mod: true, code: "Digit9" });
    const overrides = { "block.h1": "Mod+9" };
    expect(matchEvent(custom, overrides)?.id).toBe("block.h1");
  });

  it("detects conflicts", () => {
    const conflict = findConflict("Mod+Alt+1", "block.h2", {});
    expect(conflict?.id).toBe("block.h1");
    expect(findConflict("Mod+Alt+1", "block.h1", {})).toBeNull();
    expect(findConflict("Mod+Alt+1", "block.h1", { "block.h1": "Mod+2" })).toBeNull();
  });

  it("every spec has a unique default binding (when set)", () => {
    const seen = new Map<string, string>();
    for (const s of ACTION_SPECS) {
      if (!s.defaultBinding) continue;
      const n = normalizeBinding(s.defaultBinding);
      expect(seen.has(n), `duplicate binding ${n} (${s.id})`).toBe(false);
      seen.set(n, s.id);
    }
  });
});
