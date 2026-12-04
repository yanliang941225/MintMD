import { beforeEach, describe, expect, it } from "vitest";
import {
  clearAllVersions,
  createSnapshot,
  docKeyFor,
  formatVersionTime,
  getVersion,
  listVersions,
} from "../versions";

describe("document version history", () => {
  beforeEach(async () => {
    await clearAllVersions();
  });

  it("creates snapshots and lists newest first", async () => {
    const key = docKeyFor("/a/b.md", "x");
    await createSnapshot({ docKey: key, content: "v1", source: "ai", label: "AI" });
    await new Promise((r) => setTimeout(r, 2));
    await createSnapshot({ docKey: key, content: "v2", source: "manual" });
    const list = await listVersions(key);
    expect(list.length).toBe(2);
    expect(list[0].content).toBe("v2");
    expect(list[1].content).toBe("v1");
    expect(list[1].source).toBe("ai");
    expect(list[1].label).toBe("AI");
  });

  it("skips identical consecutive snapshots", async () => {
    const key = "k1";
    await createSnapshot({ docKey: key, content: "same", source: "auto" });
    const id = await createSnapshot({ docKey: key, content: "same", source: "auto" });
    expect(id).toBeNull();
    expect((await listVersions(key)).length).toBe(1);
  });

  it("skips empty and oversized content", async () => {
    expect(await createSnapshot({ docKey: "k2", content: "", source: "ai" })).toBeNull();
    const huge = "x".repeat(500_000);
    expect(await createSnapshot({ docKey: "k2", content: huge, source: "ai" })).toBeNull();
  });

  it("caps history per document but keeps other docs", async () => {
    const key = "k3";
    for (let i = 0; i < 35; i++) {
      await createSnapshot({ docKey: key, content: `v${i}`, source: "auto" });
    }
    const list = await listVersions(key);
    expect(list.length).toBe(30);
    expect(list[0].content).toBe("v34");

    await createSnapshot({ docKey: "other", content: "o1", source: "ai" });
    expect((await listVersions("other")).length).toBe(1);
  });

  it("getVersion retrieves by id", async () => {
    const id = await createSnapshot({ docKey: "k4", content: "hello", source: "import", label: "导入 X" });
    const v = await getVersion(id!);
    expect(v?.content).toBe("hello");
    expect(v?.label).toBe("导入 X");
  });

  it("docKeyFor prefers path", () => {
    expect(docKeyFor("/x/y.md", "id1")).toBe("/x/y.md");
    expect(docKeyFor(null, "id1")).toBe("untitled:id1");
  });

  it("formatVersionTime is readable", () => {
    expect(formatVersionTime(Date.now())).toBe("刚刚");
    expect(formatVersionTime(Date.now() - 5 * 60_000)).toBe("5 分钟前");
    expect(formatVersionTime(Date.now() - 2 * 3600_000)).toBe("2 小时前");
  });
});
