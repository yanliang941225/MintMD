import type { McpServerConfig, SkillConfig } from "../types";

/** Thin frontend wrapper over the Rust MCP stdio client. */

async function invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function mcpConnect(server: McpServerConfig): Promise<string> {
  return invoke<string>("mcp_connect", {
    id: server.id,
    command: server.command,
    args: server.args,
    env: server.env ?? {},
  });
}

export async function mcpRequest(
  id: string,
  method: string,
  params: unknown = {},
): Promise<unknown> {
  return invoke("mcp_request", { id, method, params });
}

export async function mcpDisconnect(id: string): Promise<void> {
  await invoke("mcp_disconnect", { id });
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

/** tools/list for one connected server. */
export async function mcpListTools(id: string): Promise<McpTool[]> {
  const result = (await mcpRequest(id, "tools/list", {})) as {
    tools?: McpTool[];
  };
  return result?.tools ?? [];
}

/** tools/call for one server. */
export async function mcpCallTool(
  id: string,
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  return mcpRequest(id, "tools/call", { name, arguments: args });
}

export interface AgentToolSpec {
  /** Unique tool name passed to the LLM (prefixed with server id). */
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  /** Where to route the call. */
  mcpServerId: string;
  mcpToolName: string;
}

/**
 * Connect every enabled MCP server and gather its tools as agent tools.
 * Failures on individual servers are reported, not fatal.
 * `routes` maps the exposed tool name to its real server/tool pair —
 * third-party ids and tool names may contain underscores, so the name
 * alone cannot be parsed reliably.
 */
export async function loadMcpTools(
  servers: McpServerConfig[],
): Promise<{
  tools: AgentToolSpec[];
  routes: Record<string, { serverId: string; toolName: string }>;
  errors: string[];
}> {
  const tools: AgentToolSpec[] = [];
  const routes: Record<string, { serverId: string; toolName: string }> = {};
  const errors: string[] = [];
  const used = new Set<string>();

  for (const s of servers) {
    if (!s.enabled) continue;
    try {
      await mcpConnect(s);
      const list = await mcpListTools(s.id);
      for (const tool of list) {
        const safe = tool.name.replace(/[^\w-]/g, "_");
        let name = `mcp_${s.id}_${safe}`.slice(0, 60);
        let n = 1;
        while (used.has(name)) name = `${name.slice(0, 56)}_${++n}`;
        used.add(name);
        tools.push({
          name,
          description: `[MCP:${s.name}] ${tool.description ?? tool.name}`,
          parameters: tool.inputSchema ?? {
            type: "object",
            properties: {},
          },
          mcpServerId: s.id,
          mcpToolName: tool.name,
        });
        routes[name] = { serverId: s.id, toolName: tool.name };
      }
    } catch (e) {
      errors.push(`${s.name}: ${e}`);
    }
  }
  return { tools, routes, errors };
}

/** Markdown block for all enabled skills — injected into the system prompt. */
export function skillsToPrompt(skills: SkillConfig[]): string {
  const enabled = skills.filter((s) => s.enabled && s.content.trim());
  if (!enabled.length) return "";
  return enabled.map((s) => s.content.trim()).join("\n\n");
}
