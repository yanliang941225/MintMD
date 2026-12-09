import type { ToolSchema } from "./providers";
import type { ToolKind } from "./permissions";

export interface ToolDefinition {
  schema: ToolSchema;
  kind: ToolKind;
  /** Human label used in permission prompts and tool cards. */
  label: string;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    kind: "editDocument",
    label: "修改图形",
    schema: {
      name: "edit_diagram",
      description:
        "在当前文档的光标处插入或替换一个专业图形/图表。language 仅支持：mermaid | echarts-bar | echarts-line | echarts-pie | echarts | dot | markmap | wavedrom | plantuml。mode=insert 插到光标处；mode=replace 替换当前 AI 上下文中的图。画图请务必使用本工具，不要只在聊天里贴代码块。",
      parameters: {
        type: "object",
        properties: {
          language: {
            type: "string",
            description:
              "图形语言：mermaid | echarts-bar | echarts-line | echarts-pie | echarts | dot | markmap | wavedrom | plantuml",
          },
          source: { type: "string", description: "图形源码" },
          mode: {
            type: "string",
            enum: ["insert", "replace"],
            description: "insert 插入新图；replace 替换当前图",
          },
          note: { type: "string", description: "给用户的一句话说明" },
        },
        required: ["language", "source", "mode"],
      },
    },
  },
  {
    kind: "editDocument",
    label: "修改当前文档",
    schema: {
      name: "edit_document",
      description:
        "编辑当前打开的 Markdown 文档。operation: insert(在光标/文末插入) | replace(替换选区或全文) | append(追加到文末)。",
      parameters: {
        type: "object",
        properties: {
          operation: {
            type: "string",
            enum: ["insert", "replace", "append"],
            description: "编辑方式",
          },
          content: {
            type: "string",
            description: "要写入的 Markdown 文本",
          },
        },
        required: ["operation", "content"],
      },
    },
  },
  {
    kind: "readFiles",
    label: "读取文件",
    schema: {
      name: "read_file",
      description: "读取工作区中的文本文件内容。",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "文件绝对路径或工作区相对路径" },
        },
        required: ["path"],
      },
    },
  },
  {
    kind: "readFiles",
    label: "列出文件",
    schema: {
      name: "list_files",
      description: "列出目录内容。",
      parameters: {
        type: "object",
        properties: {
          dir: { type: "string", description: "目录路径" },
        },
        required: ["dir"],
      },
    },
  },
  {
    kind: "writeFiles",
    label: "写入文件",
    schema: {
      name: "write_file",
      description: "创建或覆盖工作区中的文本文件。",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "目标文件路径" },
          content: { type: "string", description: "文件内容" },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    kind: "runCommand",
    label: "执行命令",
    schema: {
      name: "run_command",
      description:
        "在用户机器上执行 shell 命令（受权限控制）。仅在必要时使用，并说明目的。默认 300 秒超时（上限 1800），磁盘扫描等慢命令请传更大的 timeout_sec（如 600）或用 `timeout N cmd` 让命令自行收尾。超时不会整体失败——会返回超时前已产生的输出，据此改用更聚焦的命令。",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string", description: "要执行的命令" },
          purpose: { type: "string", description: "为什么需要执行此命令" },
          timeout_sec: {
            type: "number",
            description: "超时秒数，默认 120；大目录扫描建议 300",
          },
        },
        required: ["command"],
      },
    },
  },
];

export function toolSchemasForAgent(): ToolSchema[] {
  return TOOL_DEFINITIONS.map((t) => t.schema);
}

export function findTool(name: string): ToolDefinition | undefined {
  return TOOL_DEFINITIONS.find((t) => t.schema.name === name);
}
