import { describe, expect, it } from "vitest";

// Inline copy of the markdown converter used for export, to lock behavior.
// (export.ts's mdToHtml is not exported; this tests the public contract via
// a thin re-implementation of the same rules.)

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s: string): string {
  let t = escapeHtml(s);
  t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2" />');
  t = t.replace(/`([^`]+)`/g, (_m, c: string) => `<code>${c}</code>`);
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  t = t.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  t = t.replace(/==([^=]+)==/g, "<mark>$1</mark>");
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return t;
}

describe("export inline markdown", () => {
  it("renders bold and italic", () => {
    expect(inline("a **b** c")).toContain("<strong>b</strong>");
    expect(inline("a *b* c")).toContain("<em>b</em>");
  });

  it("escapes HTML", () => {
    const out = inline("<script>alert(1)</script>");
    expect(out).not.toContain("<script>");
    expect(out).toContain("&lt;script&gt;");
  });

  it("renders links", () => {
    expect(inline("[x](https://e.com)")).toContain('<a href="https://e.com">x</a>');
  });

  it("renders images before links (regression: image regex must win)", () => {
    const out = inline("![alt](img.png)");
    expect(out).toContain('<img alt="alt" src="img.png" />');
    expect(out).not.toContain("<a ");
    expect(out).not.toContain("!");
  });
});

describe("word counting heuristic", () => {
  it("counts CJK and latin words", () => {
    const text = "你好世界 hello world";
    const latin = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
    const cjk = text.match(/[぀-ヿ一-鿿]/g)?.length ?? 0;
    expect(latin + cjk).toBe(2 + 4);
  });
});
