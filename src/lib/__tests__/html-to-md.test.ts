import { describe, expect, it, beforeEach } from "vitest";
import { clipToNote, htmlToMarkdown } from "../html-to-md";
import { setGlobalLocale } from "../../i18n";

describe("html → markdown", () => {
  it("converts headings and paragraphs", () => {
    const md = htmlToMarkdown("<h2>标题</h2><p>这是<em>强调</em>文本。</p>");
    expect(md).toContain("## 标题");
    expect(md).toContain("*强调*");
  });

  it("converts lists and links", () => {
    const md = htmlToMarkdown(
      "<ul><li>一项</li><li><a href='https://e.com'>链接</a></li></ul>",
    );
    expect(md).toContain("- 一项");
    expect(md).toContain("[链接](https://e.com)");
  });

  it("fences code blocks with language", () => {
    const md = htmlToMarkdown(
      '<pre><code class="language-js">const a = 1;</code></pre>',
    );
    expect(md).toContain("```js");
    expect(md).toContain("const a = 1;");
  });

  it("keeps image sources", () => {
    const md = htmlToMarkdown('<img src="https://x.com/a.png" alt="图">');
    expect(md).toContain("![图](https://x.com/a.png)");
  });
});

describe("clipToNote", () => {
  beforeEach(() => setGlobalLocale("zh-CN"));

  it("adds title and source attribution", () => {
    const note = clipToNote({
      title: "文章标题",
      url: "https://example.com/post",
      markdown: "正文内容",
    });
    expect(note).toContain("## 文章标题");
    expect(note).toContain("正文内容");
    expect(note).toContain("来源：[https://example.com/post](https://example.com/post)");
  });

  it("can omit title/source", () => {
    const note = clipToNote({
      title: "T",
      url: "https://x.com",
      markdown: "正文",
      includeTitle: false,
      includeSource: false,
    });
    expect(note.trim()).toBe("正文");
  });
});
