import { describe, expect, it } from "vitest";
import { buildObjectKey, publicUrlFor, type S3Config } from "../s3";

const base: S3Config = {
  endpoint: "https://oss-cn-hangzhou.aliyuncs.com",
  region: "oss-cn-hangzhou",
  bucket: "my-bucket",
  accessKeyId: "AK",
  secretAccessKey: "SK",
  publicUrl: "",
  pathStyle: false,
  keyPrefix: "mintmd",
};

describe("s3 object keys", () => {
  it("prefixes with date folders and sanitizes names", () => {
    const key = buildObjectKey("我的 图/片?.png", "mintmd");
    expect(key).toMatch(/^mintmd\/\d{4}\/\d{2}\/\d{2}\/\d+-.*\.png$/);
    expect(key).not.toContain(" ");
    expect(key).not.toContain("?");
  });

  it("works without a prefix", () => {
    const key = buildObjectKey("a.png", "");
    expect(key).toMatch(/^\d{4}\/\d{2}\/\d{2}\/\d+-a\.png$/);
  });
});

describe("publicUrlFor", () => {
  it("prefers an explicit public URL", () => {
    expect(
      publicUrlFor({ ...base, publicUrl: "https://img.example.com" }, "a/b.png"),
    ).toBe("https://img.example.com/a/b.png");
  });

  it("builds virtual-host style URLs by default", () => {
    expect(publicUrlFor(base, "a/b.png")).toBe(
      "https://my-bucket.oss-cn-hangzhou.aliyuncs.com/a/b.png",
    );
  });

  it("builds path-style URLs for MinIO-style endpoints", () => {
    expect(
      publicUrlFor({ ...base, endpoint: "http://127.0.0.1:9000", pathStyle: true }, "k.png"),
    ).toBe("http://127.0.0.1:9000/my-bucket/k.png");
  });
});
