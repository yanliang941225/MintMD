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

describe("de-AI skill defaults", () => {
  it("ships 去 AI 味道 installed and enabled by default", async () => {
    const { DEFAULT_AI_SETTINGS, BUILTIN_SKILLS } = await import("../../types");
    const installed = DEFAULT_AI_SETTINGS.extensions.skills.find(
      (s) => s.id === "skill-de-ai",
    );
    expect(installed).toBeTruthy();
    expect(installed?.enabled).toBe(true);
    expect(installed?.builtin).toBe(true);
    const catalog = BUILTIN_SKILLS.find((s) => s.id === "skill-de-ai");
    expect(catalog?.enabled).toBe(true);
    expect(catalog?.content.length).toBeGreaterThan(100);
  });

  it("injects the de-AI rules into the system prompt", async () => {
    const { DEFAULT_AI_SETTINGS } = await import("../../types");
    const prompt = skillsToPrompt(DEFAULT_AI_SETTINGS.extensions.skills);
    expect(prompt).toContain("去 AI 味道技能");
    expect(prompt).toContain("翻案腔");
    expect(prompt).toContain("不作为改写理由");
  });
});

describe("queue & insert mode defaults", () => {
  it("ships queue enabled in insert mode by default", async () => {
    const { DEFAULT_AI_SETTINGS } = await import("../../types");
    expect(DEFAULT_AI_SETTINGS.chatQueue.enabled).toBe(true);
    expect(DEFAULT_AI_SETTINGS.chatQueue.mode).toBe("insert");
  });
});
