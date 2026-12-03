import { describe, expect, it, beforeEach } from "vitest";
import {
  checkPermission,
  clearSessionGrants,
  grantSession,
} from "../permissions";
import { DEFAULT_PERMISSIONS, type PermissionConfig } from "../../types";

const perms: PermissionConfig = { ...DEFAULT_PERMISSIONS };

describe("permission model", () => {
  beforeEach(() => clearSessionGrants());

  it("deny always blocks", () => {
    const d = checkPermission("runCommand", { command: "rm -rf /" }, {
      ...perms,
      runCommand: "deny",
    });
    expect(d.allowed).toBe(false);
    expect(d.needsPrompt).toBe(false);
  });

  it("allow runs silently", () => {
    const d = checkPermission("editDocument", { operation: "append" }, {
      ...perms,
      editDocument: "allow",
    });
    expect(d.allowed).toBe(true);
    expect(d.needsPrompt).toBe(false);
  });

  it("ask prompts unless allowlisted", () => {
    const prompt = checkPermission("runCommand", { command: "rm -rf /tmp/x" }, {
      ...perms,
      runCommand: "ask",
    });
    expect(prompt.needsPrompt).toBe(true);

    const listed = checkPermission("runCommand", { command: "ls -la" }, {
      ...perms,
      runCommand: "ask",
    });
    expect(listed.allowed).toBe(true);
    expect(listed.needsPrompt).toBe(false);
  });

  it("path allowlist auto-allows writes", () => {
    const d = checkPermission(
      "writeFiles",
      { path: "/notes/doc.assets/img.png" },
      { ...perms, writeFiles: "ask", pathAllowlist: ["**/*.assets/**"] },
    );
    expect(d.needsPrompt).toBe(false);
    expect(d.allowed).toBe(true);
  });

  it("session grant overrides ask", () => {
    grantSession("runCommand");
    const d = checkPermission("runCommand", { command: "anything" }, {
      ...perms,
      runCommand: "ask",
    });
    expect(d.allowed).toBe(true);
    expect(d.needsPrompt).toBe(false);
  });
});
