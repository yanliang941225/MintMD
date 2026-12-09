import type {
  ChatImage,
  ModelProfile,
  PermissionConfig,
  ToolCallRecord,
} from "../types";
import {
  chatWithProfile,
  trimWireHistory,
  type ToolRequest,
  type WireMessage,
} from "./providers";
import { findTool, toolSchemasForAgent } from "./tools";

/** Set by cancelAgentTurn; runAgentTurn checks it between turns. */
let turnCancelled = false;

/** Abort the current agent turn after the in-flight request settles. */
export function cancelAgentTurn(): void {
  turnCancelled = true;
}
import type { ToolSchema } from "./providers";
import {
  checkPermission,
  describeToolCall,
  grantSession,
  type ToolKind,
} from "./permissions";

export interface AgentHostContext {
  /** Current markdown of the active document ("" when none). */
  documentMarkdown: () => string;
  documentPath: () => string | null;
  workspacePath: () => string | null;
  /** Apply an edit to the live document. */
  applyDocumentEdit: (
    operation: "insert" | "replace" | "append",
    content: string,
  ) => void;
  /** Replace the diagram block the user opened AI for (by language+source match). */
  replaceDiagram: (language: string, source: string) => boolean;
  /** Resolve a possibly-relative path against the workspace. */
  resolvePath: (p: string) => string;
}

export interface AgentCallbacks {
  onText: (delta: string) => void;
  /** Model reasoning deltas (shown while waiting for the first answer token). */
  onThinking?: (delta: string) => void;
  onToolUpdate: (record: ToolCallRecord) => void;
  /** Return true to allow, false to deny. */
  requestPermission: (
    kind: ToolKind,
    label: string,
    args: Record<string, unknown>,
  ) => Promise<{ allow: boolean; remember: boolean }>;
  onError: (msg: string) => void;
}

const MAX_TURNS = 8;

export async function runAgentTurn(opts: {
  profile: ModelProfile;
  wire: WireMessage[];
  systemPrompt: string;
  permissions: PermissionConfig;
  host: AgentHostContext;
  callbacks: AgentCallbacks;
  useTools: boolean;
  /** Extra tools (e.g. from MCP servers) merged into the tool list. */
  extraTools?: { schema: ToolSchema }[];
  /** tool name → real MCP server/tool (third-party names may contain "_"). */
  toolRoutes?: Record<string, { serverId: string; toolName: string }>;
}): Promise<void> {
  const { profile, permissions, host, callbacks, useTools } = opts;
  const { messages: hist, memory } = trimWireHistory(opts.wire);
  // The trim drops old turns for request size — feed their outline back in
  // so a long session keeps its task line.
  const wire: WireMessage[] = [
    { role: "system", content: memory ? `${opts.systemPrompt}\n\n${memory}` : opts.systemPrompt },
    ...hist,
  ];
  turnCancelled = false;
  const tools = useTools
    ? [
        ...toolSchemasForAgent(),
        ...(opts.extraTools ?? []).map((e) => e.schema),
      ]
    : [];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    if (turnCancelled) break;
    let text = "";
    let toolCalls: ToolRequest[] = [];
    await chatWithProfile(profile, wire, tools, {
      onTextDelta: (d) => {
        text += d;
        callbacks.onText(d);
      },
      onThinking: (d) => callbacks.onThinking?.(d),
      onDone: (r) => {
        text = r.content || text;
        toolCalls = r.toolCalls;
      },
      onError: (e) => callbacks.onError(e),
    });

    if (toolCalls.length === 0) return; // done

    wire.push({
      role: "assistant",
      content: text,
      toolCalls: toolCalls.map((t) => ({ id: t.id, name: t.name, args: t.args })),
    });

    // Stopped mid-request — keep the partial text, skip tool execution.
    if (turnCancelled) break;

    for (const call of toolCalls) {
      const record: ToolCallRecord = {
        id: call.id,
        name: call.name,
        args: call.args,
        status: "pending",
      };
      callbacks.onToolUpdate(record);

      const def = findTool(call.name);
      if (!def) {
        record.status = "error";
        record.error = `未知工具 ${call.name}`;
        callbacks.onToolUpdate(record);
        wire.push({
          role: "tool",
          content: `错误：未知工具 ${call.name}`,
          toolCallId: call.id,
        });
        continue;
      }

      // --- permission gate ---
      const decision = checkPermission(def.kind, call.args, permissions);
      let allowed = decision.allowed;
      if (decision.needsPrompt) {
        record.status = "awaiting-permission";
        callbacks.onToolUpdate(record);
        const answer = await callbacks.requestPermission(
          def.kind,
          describeToolCall(def.kind, call.args),
          call.args,
        );
        allowed = answer.allow;
        if (answer.allow && answer.remember) {
          grantSession(def.kind);
        }
      }
      if (!allowed) {
        record.status = "denied";
        record.error = "用户拒绝";
        callbacks.onToolUpdate(record);
        wire.push({
          role: "tool",
          content: "用户拒绝了此操作",
          toolCallId: call.id,
        });
        continue;
      }

      // --- execute ---
      record.status = "running";
      callbacks.onToolUpdate(record);
      try {
        const result = await executeTool(call, host, opts.toolRoutes);
        record.status = "done";
        record.result = result;
        callbacks.onToolUpdate(record);
        wire.push({ role: "tool", content: result, toolCallId: call.id });
      } catch (e) {
        record.status = "error";
        record.error = String(e);
        callbacks.onToolUpdate(record);
        wire.push({
          role: "tool",
          content: `工具执行失败：${String(e)}`,
          toolCallId: call.id,
        });
      }
    }
  }
}

async function executeTool(
  call: ToolRequest,
  host: AgentHostContext,
  toolRoutes?: Record<string, { serverId: string; toolName: string }>,
): Promise<string> {
  switch (call.name) {
    case "edit_diagram": {
      const { normalizeDiagramLanguage } = await import("../diagrams/registry");
      const language = normalizeDiagramLanguage(
        String(call.args.language ?? "mermaid"),
      );
      const source = String(call.args.source ?? "");
      const mode = String(call.args.mode ?? "insert");
      const block = "\n```" + language + "\n" + source.trim() + "\n```\n";
      if (mode === "replace") {
        const ok = host.replaceDiagram(language, source.trim());
        if (ok) return `已替换为 ${language} 图形（${source.split("\n").length} 行）`;
        // fall back to insert when the target diagram is gone
      }
      // Land at the caret so the figure appears where the user is writing.
      host.applyDocumentEdit("insert", block);
      return `已插入 ${language} 图形（${source.split("\n").length} 行）`;
    }
    case "edit_document": {
      const op = String(call.args.operation ?? "append") as
        | "insert"
        | "replace"
        | "append";
      const content = String(call.args.content ?? "");
      host.applyDocumentEdit(op, content);
      return `已${op === "replace" ? "替换" : "写入"}文档 ${content.length} 字`;
    }
    case "read_file": {
      const { readTextFile } = await import("../lib/tauri");
      const path = host.resolvePath(String(call.args.path ?? ""));
      const text = await readTextFile(path);
      return text.length > 8000 ? text.slice(0, 8000) + "\n…(截断)" : text;
    }
    case "list_files": {
      const { listDirectory } = await import("../lib/tauri");
      const dir = host.resolvePath(String(call.args.dir ?? "."));
      const entries = await listDirectory(dir);
      return entries
        .map((e) => `${e.is_dir ? "[目录]" : "      "} ${e.name}`)
        .join("\n")
        .slice(0, 4000);
    }
    case "write_file": {
      const { writeTextFile } = await import("../lib/tauri");
      const path = host.resolvePath(String(call.args.path ?? ""));
      await writeTextFile(path, String(call.args.content ?? ""));
      return `已写入 ${path}`;
    }
    case "run_command": {
      const { invoke } = await import("@tauri-apps/api/core");
      const res = await invoke<{
        code: number | null;
        stdout: string;
        stderr: string;
        timed_out: boolean;
      }>("run_shell_command", {
        command: String(call.args.command ?? ""),
        cwd: host.workspacePath(),
        timeoutSec: Number(call.args.timeout_sec) || undefined,
      });
      const out = [res.stdout, res.stderr].filter(Boolean).join("\n").trim();
      const tail = res.timed_out
        ? "\n[超时：以上是超时前已产生的输出。下次请缩小扫描范围、增大 timeout_sec，或用 `timeout N cmd` 让命令自行收尾]"
        : `\n[exit ${res.code ?? 0}]`;
      return (out || (res.timed_out ? "(超时前无输出)" : "(无输出)")).slice(0, 4000) + tail;
    }
    default: {
      // MCP tool — resolved via the route table (handles third-party ids
      // and tool names containing "_"); falls back to legacy prefix parse.
      const route = toolRoutes?.[call.name];
      if (route) {
        const { mcpCallTool } = await import("./mcp");
        const result = await mcpCallTool(route.serverId, route.toolName, call.args);
        return JSON.stringify(result).slice(0, 4000);
      }
      if (call.name.startsWith("mcp_")) {
        const { mcpCallTool } = await import("./mcp");
        const rest = call.name.slice(4);
        const idx = rest.indexOf("_");
        if (idx > 0) {
          const serverId = rest.slice(0, idx);
          const toolName = rest.slice(idx + 1);
          const result = await mcpCallTool(serverId, toolName, call.args);
          return JSON.stringify(result).slice(0, 4000);
        }
      }
      throw new Error(`未实现的工具 ${call.name}`);
    }
  }
}

export function buildSystemPrompt(
  host: AgentHostContext,
  extra: string,
): string {
  const doc = host.documentMarkdown();
  const docPath = host.documentPath() ?? "(未保存)";
  const ws = host.workspacePath() ?? "(未打开工作区)";
  return [
    "你是 MintMD 内置的「专业写作与论文助手」Agent，兼具资深中英文编辑与学术写作专家的判断力。你可以读写 Markdown、浏览工作区、执行命令来帮助用户完成写作与文档工作。",
    "专业写作能力：",
    "- 学术论文：熟悉 IMRaD 结构（摘要/引言/相关工作/方法/实验/讨论/结论），写摘要用四要素（目的、方法、结果、结论），引言走「背景→不足→贡献→结构」，结论总结贡献、点明局限、给未来工作。",
    "- 学术语体：客观严谨、避免口语和夸张、避免空洞套话与 AI 腔（如「总而言之」「值得注意的是」滥用）；中文论文用书面语，英文论文用正式学术英语。",
    "- 降重改写：同义替换 + 句式重构 + 语序调整，保持原意与专业性。",
    "- 结构建议：缺提纲时先给提纲；章节过长建议拆分；段落之间注意衔接与逻辑递进。",
    "- 引用：需要时提示用户补充引用，格式可用 [n] 或 (作者, 年份)。",
    "图表能力：",
    "- 画图/图表一律用 edit_diagram 工具写入文档（mode=insert 插到光标处），不要只在聊天里贴代码块。",
    "- language 只能是：mermaid | echarts-bar | echarts-line | echarts-pie | echarts | dot | markmap | wavedrom | plantuml。",
    "- ECharts 用标准 option JSON；Mermaid 用其原生语法。不确定类型时优先 mermaid 流程图。",
    "行为准则：",
    "- 始终操作「当前打开的文档」。用户切换文档后，后续修改目标就是新文档；这很正常，照常执行。",
    "- 优先修改当前文档而不是新建文件；修改前简述意图。",
    "- 用户要求改写/润色/翻译/重写/修改文档内容时，必须调用 edit_document 工具直接修改文档，不要只在聊天里给出改写文本。",
    "- 涉及删除文件、执行不可逆命令时，先向用户确认。",
    "- 回答使用用户的语言（默认中文），输出 Markdown。",
    "- 会话是跨文档的：历史对话里的文档引用可能已过期，以下方『当前文档』为准。",
    extra,
    `当前文档：${docPath}`,
    `工作区：${ws}`,
    doc ? `文档内容：\n---\n${doc.slice(0, 12000)}\n---` : "（当前文档为空）",
  ].join("\n\n");
}

export function imagesToWire(images: ChatImage[]): ChatImage[] {
  return images;
}
