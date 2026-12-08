import { describe, expect, it } from "vitest";
import { skillsToPrompt } from "../mcp";
import { BUILTIN_SKILLS, RECOMMENDED_MCP } from "../../types";

describe("skills prompt injection", () => {
  it("joins enabled skill contents", () => {
    const prompt = skillsToPrompt([
      { id: "a", name: "A", description: "", content: "规则一", enabled: true, builtin: true },
      { id: "b", name: "B", description: "", content: "规则二", enabled: false, builtin: true },
    ]);
    expect(prompt).toContain("规则一");
    expect(prompt).not.toContain("规则二");
  });

  it("separates skills with real newlines", () => {
    const prompt = skillsToPrompt([
      { id: "a", name: "A", description: "", content: "规则一", enabled: true, builtin: true },
      { id: "b", name: "B", description: "", content: "规则二", enabled: true, builtin: true },
    ]);
    expect(prompt).toBe("规则一\n\n规则二");
    expect(prompt).not.toContain("\\n");
  });

  it("returns empty when nothing enabled", () => {
    expect(skillsToPrompt(BUILTIN_SKILLS.map((s) => ({ ...s, enabled: false })))).toBe("");
  });
});

describe("recommended presets", () => {
  it("ships a starter MCP set and academic skills", () => {
    expect(RECOMMENDED_MCP.length).toBeGreaterThanOrEqual(3);
    expect(RECOMMENDED_MCP.every((s) => s.command && s.id)).toBe(true);
    const ids = BUILTIN_SKILLS.map((s) => s.id);
    expect(ids).toContain("skill-academic");
    expect(ids).toContain("skill-paraphrase");
    expect(BUILTIN_SKILLS.every((s) => s.content.length > 10)).toBe(true);
  });
});

describe("queue & insert mode defaults", () => {
  it("ships queue enabled in insert mode by default", async () => {
    const { DEFAULT_AI_SETTINGS } = await import("../../types");
    expect(DEFAULT_AI_SETTINGS.chatQueue.enabled).toBe(true);
    expect(DEFAULT_AI_SETTINGS.chatQueue.mode).toBe("insert");
  });
});
