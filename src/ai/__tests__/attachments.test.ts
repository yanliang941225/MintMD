import { describe, expect, it } from "vitest";
import {
  attachmentsToPromptText,
  classifyFile,
  formatSize,
  fileToAttachment,
} from "../attachments";

function fakeFile(name: string, type: string, content: string | Uint8Array): File {
  return new File([content as BlobPart], name, { type });
}

describe("classifyFile", () => {
  it("detects images", () => {
    expect(classifyFile(fakeFile("a.png", "image/png", new Uint8Array([1])))).toBe("image");
    expect(classifyFile(fakeFile("a.jpg", "image/jpeg", new Uint8Array([1])))).toBe("image");
  });

  it("detects text by mime and extension", () => {
    expect(classifyFile(fakeFile("a.txt", "text/plain", "hi"))).toBe("text");
    expect(classifyFile(fakeFile("a.md", "", "# hi"))).toBe("text");
    expect(classifyFile(fakeFile("a.json", "application/json", "{}"))).toBe("text");
    expect(classifyFile(fakeFile("a.py", "", "print(1)"))).toBe("text");
  });

  it("treats unknown binaries as other", () => {
    expect(classifyFile(fakeFile("a.zip", "application/zip", new Uint8Array([1])))).toBe("other");
    expect(classifyFile(fakeFile("a.bin", "", new Uint8Array([1])))).toBe("other");
  });
});

describe("fileToAttachment", () => {
  it("inlines text content", async () => {
    const att = await fileToAttachment(fakeFile("note.md", "text/markdown", "# 标题"));
    expect(att.kind).toBe("text");
    expect(att.textContent).toContain("# 标题");
  });

  it("keeps metadata for binaries", async () => {
    const att = await fileToAttachment(
      fakeFile("archive.zip", "application/zip", new Uint8Array([1, 2, 3])),
    );
    expect(att.kind).toBe("other");
    expect(att.name).toBe("archive.zip");
    expect(att.size).toBe(3);
    expect(att.textContent).toBeUndefined();
  });
});

describe("attachmentsToPromptText", () => {
  it("renders text files as fenced blocks and images as notes", async () => {
    const img = await fileToAttachment(
      fakeFile("shot.png", "image/png", new Uint8Array([1])),
    );
    const txt = await fileToAttachment(fakeFile("a.ts", "", "const a = 1;"));
    const out = attachmentsToPromptText([img, txt]);
    expect(out).toContain("shot.png");
    expect(out).toContain("```typescript");
    expect(out).toContain("const a = 1;");
    expect(out).toContain("图像输入");
  });
});

describe("formatSize", () => {
  it("formats bytes/KB/MB", () => {
    expect(formatSize(500)).toBe("500 B");
    expect(formatSize(2048)).toBe("2.0 KB");
    expect(formatSize(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
