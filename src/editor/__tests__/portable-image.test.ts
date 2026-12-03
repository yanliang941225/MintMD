import { describe, expect, it } from "vitest";
import { PortableImage } from "../portable-image";

describe("PortableImage markdown serialization", () => {
  const storage = (
    PortableImage as unknown as {
      config: { addStorage?: () => unknown };
    }
  ).config;

  it("prefers the portable ref over the display src", () => {
    // addStorage is defined on the extension config
    const spec = (
      PortableImage as unknown as {
        config: { addStorage: () => { markdown: { serialize: Function } } };
      }
    ).config.addStorage();
    const written: string[] = [];
    spec.markdown.serialize(
      { write: (s: string) => written.push(s) },
      {
        attrs: {
          alt: "photo",
          src: "https://asset.localhost/abs/notes.assets/img.png",
          ref: "notes.assets/img.png",
        },
      },
    );
    expect(written.join("")).toBe("![photo](notes.assets/img.png)");
  });

  it("falls back to src when no ref is present", () => {
    const spec = (
      PortableImage as unknown as {
        config: { addStorage: () => { markdown: { serialize: Function } } };
      }
    ).config.addStorage();
    const written: string[] = [];
    spec.markdown.serialize(
      { write: (s: string) => written.push(s) },
      { attrs: { alt: "", src: "https://example.com/a.png", ref: null } },
    );
    expect(written.join("")).toBe("![](https://example.com/a.png)");
  });

  it("strips brackets from alt text", () => {
    const spec = (
      PortableImage as unknown as {
        config: { addStorage: () => { markdown: { serialize: Function } } };
      }
    ).config.addStorage();
    const written: string[] = [];
    spec.markdown.serialize(
      { write: (s: string) => written.push(s) },
      { attrs: { alt: "a[b](c)", src: "x.png", ref: "x.png" } },
    );
    expect(written.join("")).toBe("![abc](x.png)");
  });

  it("exposes a storage hook (extension point for image beds)", () => {
    expect(storage).toBeTruthy();
  });
});
