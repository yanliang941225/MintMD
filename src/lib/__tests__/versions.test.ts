import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAllVersions,
  clearVersions,
  createSnapshot,
  docKeyFor,
  formatVersionTime,
  getVersion,
  listVersions,
  pruneOrphanVersions,
  pruneVersions,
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

describe("pruning policy", () => {
  beforeEach(async () => {
    await clearAllVersions();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("expires snapshots older than 30 days", async () => {
    const key = "old-doc";
    const realNow = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(realNow - 31 * 24 * 3600_000);
    await createSnapshot({ docKey: key, content: "ancient", source: "ai" });
    vi.setSystemTime(realNow);
    expect((await listVersions(key)).length).toBe(1);
    const removed = await pruneVersions();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect((await listVersions(key)).length).toBe(0);
  });

  it("keeps snapshots within the age window", async () => {
    await createSnapshot({ docKey: "fresh", content: "v1", source: "ai" });
    expect(await pruneVersions()).toBe(0);
    expect((await listVersions("fresh")).length).toBe(1);
  });

  it("enforces the global cap across documents", async () => {
    // 30 docs × 30 snapshots = 900 > the 800 global cap
    for (let d = 0; d < 30; d++) {
      for (let i = 0; i < 30; i++) {
        await createSnapshot({
          docKey: `doc-${d}`,
          content: `v${d}-${i}`,
          source: "auto",
        });
      }
    }
    let total = 0;
    for (let d = 0; d < 30; d++) {
      total += (await listVersions(`doc-${d}`)).length;
    }
    expect(total).toBeLessThanOrEqual(800);
    expect(total).toBe(800);
    // newest entries survive: the last doc's last write is still there
    expect((await listVersions("doc-29")).length).toBe(30);
  }, 30_000);

  it("drops orphans: deleted files and closed untitled drafts", async () => {
    await createSnapshot({ docKey: "/alive.md", content: "a", source: "ai" });
    await createSnapshot({ docKey: "/gone.md", content: "g", source: "ai" });
    await createSnapshot({ docKey: "untitled:live", content: "l", source: "ai" });
    await createSnapshot({ docKey: "untitled:dead", content: "d", source: "ai" });
    const removed = await pruneOrphanVersions({
      isDocOpen: (key) => key === "untitled:live",
      pathExists: async (p) => p === "/alive.md",
    });
    expect(removed).toBe(2);
    expect((await listVersions("/alive.md")).length).toBe(1);
    expect((await listVersions("untitled:live")).length).toBe(1);
    expect((await listVersions("/gone.md")).length).toBe(0);
    expect((await listVersions("untitled:dead")).length).toBe(0);
  });

  it("clearVersions removes one document only", async () => {
    await createSnapshot({ docKey: "keep", content: "k", source: "ai" });
    await createSnapshot({ docKey: "drop", content: "d", source: "ai" });
    await clearVersions("drop");
    expect((await listVersions("drop")).length).toBe(0);
    expect((await listVersions("keep")).length).toBe(1);
  });
});
