/**
 * Slash commands for the AI input (`/`). Market-agent style: type `/`,
 * pick a command, it expands into a structured prompt.
 * Adding a command = one entry here.
 */

export interface AiCommand {
  id: string;
  /** Display label in the picker (Chinese; i18n-applied at render). */
  label: string;
  hint: string;
  /** Turn the user's free text (after the command) into a prompt. */
  build: (args: string) => string;
}

export const AI_COMMANDS: AiCommand[] = [
  {
    id: "summary",
    label: "总结",
    hint: "把选中内容/文档总结成要点",
    build: (a) =>
      `请总结以下内容，先给 3–5 条要点，再给一段简短概述。${a ? `\n\n${a}` : "\n\n（请总结当前文档）"}`,
  },
  {
    id: "polish",
    label: "润色",
    hint: "保持原意，提升表达流畅度",
    build: (a) => `请润色以下文字，保持原意与事实，提升表达流畅度，直接输出修改后的文本：\n\n${a || "（请润色当前选中的段落）"}`,
  },
  {
    id: "expand",
    label: "扩写",
    hint: "补充细节与论据",
    build: (a) => `请扩写以下内容，补充细节、论据或例子，保持原有风格：\n\n${a || "（请扩写当前选中的段落）"}`,
  },
  {
    id: "condense",
    label: "缩写",
    hint: "压缩到核心信息",
    build: (a) => `请把以下内容压缩到核心信息，去掉冗余：\n\n${a || "（请缩写当前选中的段落）"}`,
  },
  {
    id: "outline",
    label: "提纲",
    hint: "生成结构化写作提纲",
    build: (a) => `请为以下主题生成一份结构化写作提纲（含各节要点）：${a || "（当前文档主题）"}`,
  },
  {
    id: "abstract",
    label: "论文摘要",
    hint: "学术摘要（目的/方法/结果/结论）",
    build: (a) =>
      `请以学术论文规范撰写摘要（研究目的、方法、结果、结论四要素，中文约 300 字）：\n\n${a || "（基于当前文档）"}`,
  },
  {
    id: "introduction",
    label: "论文引言",
    hint: "背景—问题—贡献—结构",
    build: (a) =>
      `请撰写论文引言，遵循「研究背景 → 现有工作不足 → 本文贡献 → 论文结构」逻辑，学术语体：\n\n${a || "（基于当前文档）"}`,
  },
  {
    id: "related",
    label: "相关工作",
    hint: "文献综述段落",
    build: (a) =>
      `请撰写「相关工作」章节，按主题分组评述（指出前人工作局限），学术语体，标注引用位置用 [n]：\n\n${a || "（基于当前文档）"}`,
  },
  {
    id: "method",
    label: "方法章节",
    hint: "方法/模型描述",
    build: (a) =>
      `请撰写论文「方法」章节，结构清晰（问题定义、方法框架、关键步骤/公式），学术语体：\n\n${a || "（基于当前文档）"}`,
  },
  {
    id: "conclusion",
    label: "论文结论",
    hint: "总结贡献与展望",
    build: (a) =>
      `请撰写论文结论：总结贡献、点明局限、给出未来工作方向，避免简单重复摘要：\n\n${a || "（基于当前文档）"}`,
  },
  {
    id: "academic",
    label: "学术化改写",
    hint: "口语 → 学术语体",
    build: (a) => `请把以下文字改写为正式学术语体（客观、严谨、避免口语与夸张）：\n\n${a || "（请学术化当前选中的段落）"}`,
  },
  {
    id: "paraphrase",
    label: "降重改写",
    hint: "同义改写降低重复率",
    build: (a) => `请对以下文字做同义改写，保持原意与专业性，显著改变句式与用词以降低重复率，直接输出：\n\n${a || "（请降重当前选中的段落）"}`,
  },
  {
    id: "grammar",
    label: "语法纠错",
    hint: "修正语法与用词",
    build: (a) => `请修正以下文字的语法、标点与用词问题，直接输出修改后的文本：\n\n${a || "（请检查当前选中的段落）"}`,
  },
  {
    id: "diagram",
    label: "画图 / 图表",
    hint: "流程图、时序图、柱状图、饼图…",
    build: (a) =>
      [
        "请为以下内容生成一张专业图形，并**调用 edit_diagram 工具**写入文档（mode=insert，会插到光标处）。",
        "language 只能取这些 MintMD 支持的值之一：",
        "mermaid（流程图/时序图/类图/ER/状态图）· echarts-bar（柱状图）· echarts-line（折线图）· echarts-pie（饼图）· echarts（自定义 ECharts JSON）· dot（关系图）· markmap（思维导图）· plantuml（UML）。",
        "source 写该图形语言的合法源码；完成后用一句话说明你画了什么。",
        `内容：${a || "（基于当前文档）"}`,
      ].join("\n"),
  },
  {
    id: "translate",
    label: "翻译",
    hint: "中英互译（学术语体）",
    build: (a) => `请翻译以下内容（中→英或英→中自动判断），使用正式学术语体，保留 Markdown 结构：\n\n${a || "（请翻译当前选中的段落）"}`,
  },
  {
    id: "critique",
    label: "审阅建议",
    hint: "指出问题并给改进方向",
    build: (a) => `请以审稿人视角审阅以下内容：指出结构/逻辑/表达问题，并给出具体改进建议：\n\n${a || "（审阅当前文档）"}`,
  },
];

export function filterCommands(query: string, list: AiCommand[] = AI_COMMANDS): AiCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (c) =>
      c.id.includes(q) ||
      c.label.toLowerCase().includes(q) ||
      c.hint.toLowerCase().includes(q),
  );
}

/**
 * Built-in commands plus every enabled user skill as an invokable command —
 * the slash menu shows only what can actually run.
 */
export function commandsWithSkills(
  skills: { id: string; name: string; description: string; content: string; enabled: boolean; builtin: boolean }[],
): AiCommand[] {
  const custom = skills
    .filter((s) => s.enabled && s.content.trim() && !s.builtin)
    .map((s) => ({
      id: s.id,
      label: s.name,
      hint: s.description || "自定义技能",
      build: (args: string) =>
        `${s.content.trim()}${args ? `\n\n用户输入：${args}` : ""}`,
    }));
  return [...AI_COMMANDS, ...custom];
}

/**
 * Trailing slash token at the end of `text`, e.g. "/sum" or "润色 /pol".
 * Accepts ASCII `/` and full-width `／` (common with CJK IMEs), and the
 * slash may start the input or follow whitespace.
 * Returns the query after the slash, or null when there is no token.
 */
export function matchSlashToken(text: string): string | null {
  const m = /(?:^|\s)[／/]([^\s]*)$/.exec(text);
  return m ? m[1] : null;
}

/** Replace only the trailing slash token, keeping any earlier text. */
export function replaceSlashToken(text: string, commandId: string): string {
  return text.replace(/(?:^|\s)[／/][^\s]*$/, (m) => {
    const lead = /^\s/.test(m) ? m[0] : "";
    return `${lead}/${commandId} `;
  });
}
