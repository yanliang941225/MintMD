import { describe, expect, it } from "vitest";
import { pdfItemsToMarkdown } from "../pdf";
import {
  getImporterForExt,
  installBuiltinImporters,
  titleFromFilename,
} from "../index";

function item(str: string, size: number, y: number, bold = false) {
  return { str, transform: [1, 0, 0, size, 0, y], fontName: bold ? "Bold" : "Regular" };
}

describe("pdfItemsToMarkdown", () => {
  it("detects headings from font size", () => {
    const md = pdfItemsToMarkdown([
      item("Chapter One", 28, 700),
      item("Body text here", 12, 650),
    ]);
    expect(md).toContain("# Chapter One");
    expect(md).toContain("Body text here");
  });

  it("splits h2 vs h3 by relative size", () => {
    const md = pdfItemsToMarkdown([
      item("Section", 20, 700),
      item("Subsection", 16, 660),
      item("Plain", 12, 620),
    ]);
    expect(md).toContain("## Section");
    expect(md).toContain("### Subsection");
  });

  it("turns bullets into a list", () => {
    const md = pdfItemsToMarkdown([
      item("• first", 12, 600),
      item("• second", 12, 580),
    ]);
    expect(md).toContain("- first");
    expect(md).toContain("- second");
  });

  it("keeps numbered lists numbered", () => {
    const md = pdfItemsToMarkdown([
      item("1. alpha", 12, 600),
      item("2. beta", 12, 580),
    ]);
    expect(md).toContain("1. alpha");
    expect(md).toContain("2. beta");
  });

  it("bolds runs marked bold", () => {
    const md = pdfItemsToMarkdown([item("emphasis", 12, 600, true)]);
    expect(md).toContain("**emphasis**");
  });

  it("returns empty for no items", () => {
    expect(pdfItemsToMarkdown([])).toBe("");
  });
});

describe("importer registry", () => {
  it("resolves pdf and docx extensions", () => {
    installBuiltinImporters();
    expect(getImporterForExt("pdf")?.id).toBe("pdf");
    expect(getImporterForExt("DOCX")?.id).toBe("docx");
    expect(getImporterForExt("doc")?.id).toBe("docx");
    expect(getImporterForExt("txt")).toBeNull();
  });

  it("derives a title from the filename", () => {
    expect(titleFromFilename("Report.FINAL.pdf")).toBe("Report.FINAL");
    expect(titleFromFilename("my doc.docx")).toBe("my doc");
  });
});
