import type { PermissionConfig, PermissionMode } from "../types";

export type ToolKind =
  | "editDocument"
  | "readFiles"
  | "writeFiles"
  | "runCommand";

export interface PermissionDecision {
  allowed: boolean;
  /** Ask the user when this is true and the mode is "ask". */
  needsPrompt: boolean;
  reason: string;
}

/** Always-allow session grants (tool name → true) set when the user clicks 「总是允许」. */
const sessionGrants = new Set<string>();

export function grantSession(toolKey: string): void {
  sessionGrants.add(toolKey);
}

export function clearSessionGrants(): void {
  sessionGrants.clear();
}

function modeFor(kind: ToolKind, perms: PermissionConfig): PermissionMode {
  switch (kind) {
    case "editDocument":
      return perms.editDocument;
    case "readFiles":
      return perms.readFiles;
    case "writeFiles":
      return perms.writeFiles;
    case "runCommand":
      return perms.runCommand;
  }
}

function matchesAllowlist(patterns: string[], value: string): boolean {
  return patterns.some((p) => {
    try {
      return new RegExp(p).test(value);
    } catch {
      return value.includes(p);
    }
  });
}

/**
 * Decide whether a tool call may run.
 * Mirrors the allow / ask / deny model used by agent CLIs:
 *  - deny  → never run
 *  - allow → run silently (or when in session allow-list)
 *  - ask   → run silently only when it matches the allowlist / path allowlist,
 *            otherwise surface a permission prompt
 */
export function checkPermission(
  kind: ToolKind,
  args: Record<string, unknown>,
  perms: PermissionConfig,
): PermissionDecision {
  const key = `${kind}:${String(args.command ?? args.path ?? "")}`;
  if (sessionGrants.has(key) || sessionGrants.has(kind)) {
    return { allowed: true, needsPrompt: false, reason: "本次会话已授权" };
  }

  const mode = modeFor(kind, perms);
  if (mode === "deny") {
    return { allowed: false, needsPrompt: false, reason: "权限被拒绝（deny）" };
  }
  if (mode === "allow") {
    return { allowed: true, needsPrompt: false, reason: "自动允许" };
  }

  // mode === "ask"
  if (kind === "runCommand") {
    const cmd = String(args.command ?? "");
    if (matchesAllowlist(perms.commandAllowlist, cmd)) {
      return { allowed: true, needsPrompt: false, reason: "命令在白名单中" };
    }
  }
  if (kind === "writeFiles") {
    const path = String(args.path ?? "");
    if (
      perms.pathAllowlist.some((glob) => {
        // tiny glob: ** / *
        const re = new RegExp(
          "^" +
            glob
              .replace(/[.+^${}()|[\]\\]/g, "\\$&")
              .replace(/\*\*/g, ".*")
              .replace(/\*/g, "[^/]*") +
            "$",
        );
        return re.test(path);
      })
    ) {
      return { allowed: true, needsPrompt: false, reason: "路径在白名单中" };
    }
  }
  return { allowed: true, needsPrompt: true, reason: "需要用户确认" };
}

export function describeToolCall(
  kind: ToolKind,
  args: Record<string, unknown>,
): string {
  switch (kind) {
    case "editDocument":
      return `修改当前文档（${String(args.operation ?? "replace")}）`;
    case "readFiles":
      return `读取 ${String(args.path ?? args.dir ?? "文件")}`;
    case "writeFiles":
      return `写入 ${String(args.path ?? "文件")}`;
    case "runCommand":
      return `执行命令：${String(args.command ?? "")}`;
  }
}
