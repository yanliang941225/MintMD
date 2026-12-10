import { describe, expect, it } from "vitest";
import { renderAiMarkdown, summarizeToolArgs } from "../ai-markdown";

describe("renderAiMarkdown", () => {
  it("renders a table instead of raw Markdown source", () => {
    const html = renderAiMarkdown(
      "| 项目 | 数值 |\n|---|---|\n| 已用 | **777 GiB** |",
    );
    expect(html).toContain("<table>");
    expect(html).toContain("<strong>777 GiB</strong>");
    expect(html).not.toContain("|---|");
  });

  it("renders headings, lists and inline code", () => {
    const html = renderAiMarkdown("## 标题二\n- 甲\n- 乙\n\n`code` 段");
    expect(html).toContain("<h2>");
    expect(html).toContain("<ul>");
    expect(html).toContain("<code>code</code>");
  });

  it("renders inline KaTeX math", () => {
    const html = renderAiMarkdown("质能方程 $E=mc^2$ 在此。");
    expect(html).toContain('class="katex"');
    expect(html).not.toContain("$E=mc^2$");
  });

  it("renders block math as a block element", () => {
    const html = renderAiMarkdown("$$\n\\int_a^b f(x)\\,dx\n$$");
    expect(html).toContain('class="ai-math-block"');
    expect(html).toContain('class="katex"');
  });

  it("escapes raw HTML in the source", () => {
    const html = renderAiMarkdown("<script>alert(1)</script>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("returns empty string for blank input", () => {
    expect(renderAiMarkdown("")).toBe("");
  });
});

describe("summarizeToolArgs", () => {
  it("summarizes a shell command with its purpose", () => {
    const s = summarizeToolArgs("run_command", {
      command: "df -h",
      purpose: "查看磁盘剩余空间",
    });
    expect(s).toEqual({ title: "df -h", detail: "查看磁盘剩余空间" });
  });

  it("summarizes a diagram edit", () => {
    const s = summarizeToolArgs("edit_diagram", {
      language: "echarts-pie",
      mode: "insert",
      note: "展示占比",
    });
    expect(s?.title).toBe("echarts-pie · insert");
    expect(s?.detail).toBe("展示占比");
  });

  it("returns null for unknown tools", () => {
    expect(summarizeToolArgs("some_mcp_tool", { a: 1 })).toBeNull();
  });
});
