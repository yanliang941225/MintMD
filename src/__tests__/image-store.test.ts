import { describe, expect, it } from "vitest";
import { refToDisplayUrl } from "../lib/image-store";

// In tests there is no Tauri runtime, so toDisplayUrl is identity and we
// can assert the resolved filesystem path directly.
describe("refToDisplayUrl", () => {
  const doc = "/Users/mac/notes/README.md";

  it("passes through remote and inline sources untouched", async () => {
    expect(await refToDisplayUrl("https://a.com/x.png", doc)).toBe(
      "https://a.com/x.png",
    );
    expect(await refToDisplayUrl("data:image/png;base64,xx", doc)).toBe(
      "data:image/png;base64,xx",
    );
  });

  it("resolves a relative ref against the document directory", async () => {
    expect(await refToDisplayUrl("docs/images/a.png", doc)).toBe(
      "/Users/mac/notes/docs/images/a.png",
    );
  });

  it("collapses .. and . segments", async () => {
    expect(await refToDisplayUrl("../img/a.png", doc)).toBe(
      "/Users/mac/img/a.png",
    );
    expect(await refToDisplayUrl("./assets/./b.png", doc)).toBe(
      "/Users/mac/notes/assets/b.png",
    );
  });

  it("keeps absolute paths as-is", async () => {
    expect(await refToDisplayUrl("/tmp/a.png", doc)).toBe("/tmp/a.png");
    expect(await refToDisplayUrl("C:/pics/a.png", doc)).toBe("C:/pics/a.png");
    expect(await refToDisplayUrl("C:\\pics\\a.png", doc)).toBe("C:/pics/a.png");
  });

  it("returns the ref unchanged when the document has no path", async () => {
    expect(await refToDisplayUrl("docs/a.png", null)).toBe("docs/a.png");
    expect(await refToDisplayUrl("/tmp/a.png", undefined)).toBe("/tmp/a.png");
  });
});
