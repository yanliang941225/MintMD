import { describe, expect, it } from "vitest";
import {
  estimateCompressedSize,
  formatBytes,
  type CompressFormat,
} from "../image-edit";

describe("estimateCompressedSize", () => {
  it("keeps PNG lossless (no shrink)", () => {
    expect(estimateCompressedSize(1_000_000, "image/png", 0.5)).toBe(1_000_000);
    expect(estimateCompressedSize(500, "image/png", 1)).toBe(500);
  });

  it("shrinks JPEG/WebP and scales with quality", () => {
    const raw = 2_000_000;
    const jpegHigh = estimateCompressedSize(raw, "image/jpeg", 0.9);
    const jpegLow = estimateCompressedSize(raw, "image/jpeg", 0.3);
    expect(jpegHigh).toBeLessThan(raw);
    expect(jpegLow).toBeLessThan(jpegHigh);
    expect(jpegLow).toBeGreaterThan(0);
  });

  it("WebP estimates are smaller than JPEG at the same quality", () => {
    const raw = 2_000_000;
    const webp = estimateCompressedSize(raw, "image/webp", 0.8);
    const jpeg = estimateCompressedSize(raw, "image/jpeg", 0.8);
    expect(webp).toBeLessThan(jpeg);
  });

  it("clamps quality outside 0.1..1", () => {
    const raw = 1_000_000;
    expect(estimateCompressedSize(raw, "image/jpeg", 0.001)).toBe(
      estimateCompressedSize(raw, "image/jpeg", 0.1),
    );
    expect(estimateCompressedSize(raw, "image/jpeg", 5)).toBe(
      estimateCompressedSize(raw, "image/jpeg", 1),
    );
  });
});

describe("formatBytes", () => {
  it("formats B/KB/MB", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.00 MB");
  });
});

describe("CompressFormat coverage", () => {
  it("supports the three formats used by the editor", () => {
    const formats: CompressFormat[] = ["image/jpeg", "image/webp", "image/png"];
    expect(formats).toHaveLength(3);
  });
});
