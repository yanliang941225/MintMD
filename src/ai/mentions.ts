/**
 * `@` mentions in the AI input: reference the current doc, open tabs,
 * or any Markdown file in the workspace. On send, references resolve
 * to their contents and join the prompt context.
 */
import { useWorkspace } from "../stores/workspace";
import { readTextFile, listDirectory, isTauri } from "../lib/tauri";

export interface MentionItem {
  /** Display name shown in the picker. */
  label: string;
  /** Text inserted into the input, e.g. `@报告.md`. */
  token: string;
  kind: "current" | "open" | "file";
  /** Path to resolve at send time (null for current untitled). */
  path: string | null;
  workspaceId?: string;
}

const MD_RE = /\\.md$|\\.markdown$/i;

/** Build the mention picker list (current doc + open tabs + workspace .md). */
export async function collectMentionItems(): Promise<MentionItem[]> {
  const ws = useWorkspace.getState();
  const items: MentionItem[] = [];

  const active = ws.getActive();
  if (active) {
    items.push({
      label: `${active.name}（当前文档）`,
      token: `@${active.name}`,
      kind: "current",
      path: active.path,
      workspaceId: active.id,
    });
  }
  for (const f of ws.files) {
    if (f.id === active?.id) continue;
    items.push({
      label: f.name,
      token: `@${f.name}`,
      kind: "open",
      path: f.path,
      workspaceId: f.id,
    });
  }
  if (ws.workspacePath && isTauri()) {
    try {
      const entries = await listDirectory(ws.workspacePath);
      const openPaths = new Set(
        ws.files.map((f) => f.path).filter(Boolean) as string[],
      );
      for (const e of entries.slice(0, 40)) {
        if (e.is_dir || !MD_RE.test(e.name)) continue;
        if (openPaths.has(e.path)) continue;
        items.push({
          label: e.name,
          token: `@${e.name}`,
          kind: "file",
          path: e.path,
        });
      }
    } catch {
      /* workspace unreadable */
    }
  }
  return items;
}

const MAX_FILE_CHARS = 12_000;

/** Resolve `@name` tokens in `text` into file contents for the prompt. */
export async function resolveMentions(
  text: string,
): Promise<{ text: string; context: string }> {
  const tokens = [...text.matchAll(/@([^@\\s，。；;]+)/g)].map((m) => m[1]);
  if (!tokens.length) return { text, context: "" };

  const items = await collectMentionItems();
  const parts: string[] = [];
  const seen = new Set<string>();

  for (const name of tokens) {
    const item = items.find((it) =>
      it.token === `@${name}` || it.label.startsWith(name) || it.token.includes(name),
    );
    if (!item || seen.has(item.token)) continue;
    seen.add(item.token);

    let content = "";
    const ws = useWorkspace.getState();
    if (item.workspaceId) {
      const f = ws.files.find((x) => x.id === item.workspaceId);
      content = f?.content ?? "";
    } else if (item.path) {
      try {
        content = await readTextFile(item.path);
      } catch {
        content = "（无法读取该文件）";
      }
    }
    if (content.length > MAX_FILE_CHARS) {
      content = `${content.slice(0, MAX_FILE_CHARS)}\n…（截断）`;
    }
    parts.push(`### ${item.label}\n${content}`);
  }

  return {
    text,
    context: parts.length
      ? `以下是用户在对话中 @ 引用的文件内容：\n\n${parts.join("\n\n")}`
      : "",
  };
}
