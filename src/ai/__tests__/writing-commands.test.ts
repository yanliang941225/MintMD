import { describe, expect, it } from "vitest";
import {
  AI_COMMANDS,
  commandsWithSkills,
  filterCommands,
  matchSlashToken,
  replaceSlashToken,
} from "../writing-commands";

describe("AI slash commands", () => {
  it("has academic and writing commands", () => {
    const ids = AI_COMMANDS.map((c) => c.id);
    expect(ids).toContain("abstract");
    expect(ids).toContain("introduction");
    expect(ids).toContain("conclusion");
    expect(ids).toContain("paraphrase");
    expect(ids).toContain("academic");
    expect(ids).toContain("diagram");
  });

  it("filters by label and hint", () => {
    expect(filterCommands("摘").map((c) => c.id)).toContain("abstract");
    expect(filterCommands("降重").map((c) => c.id)).toContain("paraphrase");
    expect(filterCommands("diagram").map((c) => c.id)).toContain("diagram");
  });

  it("matches a trailing slash token at start or after whitespace", () => {
    expect(matchSlashToken("/")).toBe("");
    expect(matchSlashToken("/sum")).toBe("sum");
    expect(matchSlashToken("帮我 /sum")).toBe("sum");
    expect(matchSlashToken("润色 ／")).toBe("");
    expect(matchSlashToken("润色 ／pol")).toBe("pol");
  });

  it("does not match a slash glued to a word", () => {
    expect(matchSlashToken("路径a/b")).toBeNull();
    expect(matchSlashToken("total/or")).toBeNull();
  });

  it("replaces only the trailing slash token", () => {
    expect(replaceSlashToken("/", "polish")).toBe("/polish ");
    expect(replaceSlashToken("帮我 /sum", "polish")).toBe("帮我 /polish ");
    expect(replaceSlashToken("润色 ／", "polish")).toBe("润色 /polish ");
  });

  it("build returns a prompt containing the args", () => {
    const cmd = AI_COMMANDS.find((c) => c.id === "polish")!;
    expect(cmd.build("这段文字")).toContain("这段文字");
  });

  it("diagram command tells the agent to call edit_diagram with supported langs", () => {
    const cmd = AI_COMMANDS.find((c) => c.id === "diagram")!;
    const prompt = cmd.build("一个登录流程");
    expect(prompt).toContain("edit_diagram");
    expect(prompt).toContain("mermaid");
    expect(prompt).toContain("echarts-bar");
    expect(prompt).toContain("一个登录流程");
  });

  it("merges enabled custom skills as invokable commands, skips builtins/disabled", () => {
    const list = commandsWithSkills([
      { id: "skill-academic", name: "学术写作", description: "", content: "x".repeat(50), enabled: true, builtin: true },
      { id: "my-skill", name: "我的技能", description: "自定义", content: "规则A", enabled: true, builtin: false },
      { id: "off-skill", name: "关闭的", description: "", content: "规则B", enabled: false, builtin: false },
    ]);
    expect(list.some((c) => c.id === "summary")).toBe(true);
    expect(list.some((c) => c.id === "my-skill")).toBe(true);
    expect(list.some((c) => c.id === "off-skill")).toBe(false);
    // builtins come from AI_COMMANDS, skill-academic must not be duplicated
    expect(list.filter((c) => c.id === "skill-academic").length).toBe(0);
    const custom = list.find((c) => c.id === "my-skill")!;
    expect(custom.build("补充说明")).toContain("规则A");
    expect(custom.build("补充说明")).toContain("补充说明");
  });

  it("every command has unique id and a builder", () => {
    const ids = new Set(AI_COMMANDS.map((c) => c.id));
    expect(ids.size).toBe(AI_COMMANDS.length);
    for (const c of AI_COMMANDS) {
      expect(typeof c.build).toBe("function");
      expect(c.label.length).toBeGreaterThan(0);
    }
  });
});
