import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkForUpdates,
  isNewer,
  pickInstallerAsset,
  shouldShowUpdateBanner,
} from "../updater";
import type { UpdateInfo } from "../../types";
import fixture from "./fixtures/github-release.json";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

import { invoke } from "@tauri-apps/api/core";
const mockedInvoke = vi.mocked(invoke);

const INFO: UpdateInfo = {
  version: "v0.2.0",
  notes: "notes",
  htmlUrl: "https://github.com/yanliang941225/MintMD/releases/tag/v0.2.0",
  assets: [{ name: "a.dmg", url: "https://example.com/a.dmg" }],
};

function stubNavigator(platform: string, userAgent: string) {
  vi.stubGlobal("navigator", { platform, userAgent });
}

beforeEach(() => {
  mockedInvoke.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isNewer", () => {
  it("is false for equal versions", () => {
    expect(isNewer("0.1.0", "0.1.0")).toBe(false);
    expect(isNewer("v0.1.0", "0.1.0")).toBe(false);
  });

  it("is false for older versions", () => {
    expect(isNewer("0.1.0", "0.2.0")).toBe(false);
    expect(isNewer("v0.1.9", "0.2.0")).toBe(false);
  });

  it("is true for newer versions, ignoring the v prefix", () => {
    expect(isNewer("0.2.0", "0.1.0")).toBe(true);
    expect(isNewer("v0.2.0", "0.1.0")).toBe(true);
    expect(isNewer("1.0.0", "0.9.9")).toBe(true);
  });

  it("compares segments numerically, not lexically", () => {
    expect(isNewer("0.10.0", "0.9.0")).toBe(true);
    expect(isNewer("0.2.0", "0.10.0")).toBe(false);
  });

  it("treats missing segments as zero", () => {
    expect(isNewer("0.2", "0.1.0")).toBe(true);
    expect(isNewer("0.1", "0.1.0")).toBe(false);
  });
});

describe("shouldShowUpdateBanner", () => {
  it("hides when there is no update", () => {
    expect(shouldShowUpdateBanner(null, "")).toBe(false);
  });

  it("shows a fresh update when nothing was skipped", () => {
    expect(shouldShowUpdateBanner(INFO, "")).toBe(true);
  });

  it("hides a version the user already skipped", () => {
    expect(shouldShowUpdateBanner(INFO, "v0.2.0")).toBe(false);
  });

  it("shows again once a newer version lands", () => {
    expect(shouldShowUpdateBanner(INFO, "v0.1.5")).toBe(true);
  });
});

describe("pickInstallerAsset", () => {
  const assets = [
    { name: "MintMD_0.2.0_arm64.deb", url: "u-deb" },
    { name: "MintMD_0.2.0_amd64.AppImage", url: "u-appimage" },
    { name: "MintMD_0.2.0_x64-setup.exe", url: "u-exe" },
    { name: "MintMD_0.2.0_x64.msi", url: "u-msi" },
    { name: "MintMD_0.2.0_arm64.dmg", url: "u-arm64-dmg" },
    { name: "MintMD_0.2.0_universal.dmg", url: "u-universal-dmg" },
  ];

  it("prefers the universal dmg on macOS", () => {
    stubNavigator("MacIntel", "Mozilla/5.0 (Macintosh; Intel Mac OS X)");
    expect(pickInstallerAsset(assets)?.url).toBe("u-universal-dmg");
  });

  it("falls back to arm64 dmg, then any dmg", () => {
    stubNavigator("MacIntel", "Mozilla/5.0 (Macintosh)");
    expect(
      pickInstallerAsset([
        { name: "a_arm64.dmg", url: "arm" },
        { name: "b.dmg", url: "any" },
      ])?.url,
    ).toBe("arm");
    expect(pickInstallerAsset([{ name: "b.dmg", url: "any" }])?.url).toBe(
      "any",
    );
  });

  it("prefers exe then msi on Windows", () => {
    stubNavigator("Win32", "Mozilla/5.0 (Windows NT 10.0)");
    expect(pickInstallerAsset(assets)?.url).toBe("u-exe");
    expect(
      pickInstallerAsset([
        { name: "a.msi", url: "msi" },
        { name: "b.dmg", url: "dmg" },
      ])?.url,
    ).toBe("msi");
  });

  it("prefers AppImage then deb on Linux", () => {
    stubNavigator("Linux x86_64", "Mozilla/5.0 (X11; Linux x86_64)");
    expect(pickInstallerAsset(assets)?.url).toBe("u-appimage");
    expect(pickInstallerAsset([{ name: "a.deb", url: "deb" }])?.url).toBe(
      "deb",
    );
  });

  it("returns null when nothing matches", () => {
    stubNavigator("MacIntel", "Mozilla/5.0 (Macintosh)");
    expect(pickInstallerAsset([{ name: "notes.txt", url: "x" }])).toBeNull();
    expect(pickInstallerAsset([])).toBeNull();
  });
});

describe("checkForUpdates", () => {
  const httpOk = (status: number, body: string) => {
    mockedInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === "app_version") return "0.1.0";
      if (cmd === "http_request") return { status, body };
      throw new Error(`unexpected command ${cmd}`);
    });
  };

  it("falls back to the default repo when the setting is empty", async () => {
    mockedInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === "app_version") return "0.1.0";
      if (cmd === "http_request") return { status: 404, body: "" };
      throw new Error(`unexpected command ${cmd}`);
    });
    await expect(checkForUpdates("   ")).resolves.toBeNull();
    const call = mockedInvoke.mock.calls.find((c) => c[0] === "http_request");
    expect((call?.[1] as { url: string }).url).toContain(
      "yanliang941225/MintMD",
    );
  });

  it("sends a User-Agent — GitHub 403s without one", async () => {
    httpOk(404, "");
    await checkForUpdates("yanliang941225/MintMD");
    const call = mockedInvoke.mock.calls.find((c) => c[0] === "http_request");
    expect(call?.[1]).toMatchObject({
      headers: expect.objectContaining({
        "User-Agent": expect.stringContaining("MintMD"),
      }),
    });
  });

  it("accepts a full GitHub URL and normalizes the slug", async () => {
    httpOk(404, "");
    await checkForUpdates("https://github.com/yanliang941225/MintMD/");
    const call = mockedInvoke.mock.calls.find((c) => c[0] === "http_request");
    expect((call?.[1] as { url: string }).url).toBe(
      "https://api.github.com/repos/yanliang941225/MintMD/releases/latest",
    );
  });

  it("returns null on 404 (no releases yet) — silent, not an error", async () => {
    httpOk(404, "");
    await expect(checkForUpdates("yanliang941225/MintMD")).resolves.toBeNull();
  });

  it("returns null on 403 (rate limited / rejected) — silent", async () => {
    httpOk(403, '{"message":"API rate limit exceeded"}');
    await expect(checkForUpdates("yanliang941225/MintMD")).resolves.toBeNull();
  });

  it("parses a newer release from the GitHub payload", async () => {
    httpOk(200, JSON.stringify(fixture));
    const info = await checkForUpdates("yanliang941225/MintMD");
    expect(info).not.toBeNull();
    expect(info?.version).toBe("v0.2.0");
    expect(info?.notes).toContain("网页剪藏");
    expect(info?.htmlUrl).toContain("releases/tag/v0.2.0");
    expect(info?.assets.map((a) => a.name)).toEqual([
      "MintMD_0.2.0_universal.dmg",
      "MintMD_0.2.0_x64-setup.exe",
      "MintMD_0.2.0_amd64.AppImage",
      "MintMD_0.2.0_arm64.deb",
    ]);
  });

  it("returns null when the release is not newer than the running version", async () => {
    httpOk(200, JSON.stringify({ ...fixture, tag_name: "v0.1.0" }));
    await expect(checkForUpdates("x/y")).resolves.toBeNull();
    httpOk(200, JSON.stringify({ ...fixture, tag_name: "v0.0.9" }));
    await expect(checkForUpdates("x/y")).resolves.toBeNull();
  });

  it("returns null on a malformed payload instead of throwing", async () => {
    httpOk(200, "not-json{");
    await expect(checkForUpdates("x/y")).resolves.toBeNull();
    httpOk(200, JSON.stringify({ tag_name: "" }));
    await expect(checkForUpdates("x/y")).resolves.toBeNull();
  });

  it("propagates network failures so callers can stay quiet", async () => {
    mockedInvoke.mockImplementation(async (cmd: string) => {
      if (cmd === "app_version") return "0.1.0";
      if (cmd === "http_request") throw new Error("network down");
      throw new Error(`unexpected command ${cmd}`);
    });
    await expect(checkForUpdates("x/y")).rejects.toThrow("network down");
  });
});
