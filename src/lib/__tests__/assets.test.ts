import { describe, expect, it } from "vitest";
import {
  assetLocationFor,
  assetRef,
  makeAssetFileName,
  normalizeExt,
  sanitizeFileName,
  stamp,
} from "../assets";

describe("asset naming", () => {
  it("stamps date-time compactly", () => {
    const d = new Date(2026, 11, 3, 9, 5, 7);
    expect(stamp(d)).toBe("20261203-090507");
  });

  it("normalizes extensions", () => {
    expect(normalizeExt(".PNG")).toBe("png");
    expect(normalizeExt("jpeg")).toBe("jpeg");
    expect(normalizeExt("")).toBe("png");
    expect(normalizeExt("...")).toBe("png");
  });

  it("builds asset file names", () => {
    const name = makeAssetFileName(".JPG", new Date(2026, 11, 3, 0, 0, 0), "ab12");
    expect(name).toBe("img-20261203-000000-ab12.jpg");
  });

  it("sanitizes fallback names", () => {
    expect(sanitizeFileName("my photo (1).png")).toBe("my_photo_1_.png");
    expect(sanitizeFileName("   ")).toBe("image");
    expect(sanitizeFileName("___")).toBe("image");
    expect(sanitizeFileName("")).toBe("image");
  });
});

describe("asset location", () => {
  it("returns null for unsaved docs", () => {
    expect(assetLocationFor(null)).toBeNull();
    expect(assetLocationFor(undefined)).toBeNull();
    expect(assetLocationFor("")).toBeNull();
  });

  it("uses a sibling folder named after the document", () => {
    const loc = assetLocationFor("/notes/deep/my-post.md");
    expect(loc).toEqual({
      dirPath: "/notes/deep/my-post.assets",
      refPrefix: "my-post.assets",
    });
  });

  it("supports windows separators and no extension", () => {
    const loc = assetLocationFor("C:\\docs\\draft.md");
    expect(loc?.refPrefix).toBe("draft.assets");
    expect(assetLocationFor("/docs/README")?.refPrefix).toBe("README.assets");
  });

  it("builds relative refs", () => {
    const loc = assetLocationFor("/a/b/doc.md")!;
    expect(assetRef(loc, "img-1.png")).toBe("doc.assets/img-1.png");
  });
});
