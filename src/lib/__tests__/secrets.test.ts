import { describe, expect, it } from "vitest";
import { looksLikeSecret, maskKey } from "../secrets";

describe("maskKey", () => {
  it("shows only the last 4 characters", () => {
    expect(maskKey("sk-abcdefghijklmnop")).toBe("…mnop");
  });

  it("masks short keys entirely", () => {
    expect(maskKey("short")).toBe("••••••");
    expect(maskKey("")).toBe("");
    expect(maskKey("   ")).toBe("");
  });

  it("never leaks the middle of the key", () => {
    const masked = maskKey("sk-ant-verysecretvalue1234");
    expect(masked).not.toContain("verysecret");
    expect(masked).not.toContain("sk-ant");
    expect(masked.endsWith("1234")).toBe(true);
  });
});

describe("looksLikeSecret", () => {
  it("detects common key prefixes", () => {
    expect(looksLikeSecret("sk-" + "x".repeat(20))).toBe(true);
    expect(looksLikeSecret("sk-ant-" + "x".repeat(20))).toBe(true);
    expect(looksLikeSecret("https://api.openai.com/v1")).toBe(false);
    expect(looksLikeSecret("gpt-4o-mini")).toBe(false);
    expect(looksLikeSecret(123)).toBe(false);
    expect(looksLikeSecret("sk-short")).toBe(false);
  });
});
