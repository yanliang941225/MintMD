import { describe, expect, it } from "vitest";
import { filterSlashCommands, SLASH_COMMANDS } from "../slash-commands";

describe("slash command filtering", () => {
  it("returns everything for empty query", () => {
    expect(filterSlashCommands("").length).toBe(SLASH_COMMANDS.length);
  });

  it("matches by chinese keyword", () => {
    const titles = filterSlashCommands("表格").map((c) => c.id);
    expect(titles).toContain("table");
  });

  it("matches by english keyword and id", () => {
    expect(filterSlashCommands("mermaid").map((c) => c.id)).toContain("mermaid");
    expect(filterSlashCommands("h2").map((c) => c.id)).toContain("h2");
    expect(filterSlashCommands("todo").map((c) => c.id)).toContain("task");
  });

  it("returns empty for nonsense", () => {
    expect(filterSlashCommands("zzzznotfound")).toHaveLength(0);
  });

  it("every command has a unique id and icon", () => {
    const ids = new Set(SLASH_COMMANDS.map((c) => c.id));
    expect(ids.size).toBe(SLASH_COMMANDS.length);
    for (const c of SLASH_COMMANDS) {
      expect(c.icon).toBeTruthy();
      expect(c.titleKey).toBeTruthy();
    }
  });
});
