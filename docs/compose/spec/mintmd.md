---
feature: mintmd
status: delivered
updated: 2026-12-03
source: feat/mintmd-v1
---

# MintMD — 免费 AI Markdown 编辑器（桌面三端）

## Report

**What was built** — MintMD 0.1.0，一款 Tauri 2 + React + TipTap 的桌面 Markdown 编辑器，具备：
- Typora 式实时 WYSIWYG（`#`/`**`/列表等输入规则）+ 源码模式（⌘⇧P）
- 表格、任务列表、代码块、高亮、链接、图片、KaTeX 行内/块级公式、Mermaid 图表
- 文件树工作区、多标签、自动保存（分标签防抖）、关闭确认、大纲、查找/替换
- 浅/深色主题、自定义 CSS、字号行高、拼写检查、专注/打字机模式、字数统计
- AI：侧边栏对话（文档上下文 + 插入/替换）、选区浮动工具（改写/润色/翻译/纠错）、OpenAI 兼容自定义 base_url/key/model，经 Rust 代理解析 SSE
- 导出 Markdown / HTML / PDF（打印管线）/ Word（.doc）
- 快捷键体系、设置面板持久化（tauri-plugin-store + localStorage 回退）
- 三端打包配置（app/dmg/msi/nsis/deb/appimage + 图标）

**Verification** —
- `npx tsc --noEmit` PASS
- `npx vitest run` PASS（14 tests：markdown-io 6、export 5、ai client 3）
- `npx vite build` PASS
- `cargo check`（src-tauri）PASS
- Playwright 冒烟：WYSIWYG 输入规则渲染正确（# → H1、** → strong、列表）、深色主题切换、工具栏/侧栏/状态栏正常

**Review** — 两轮独立评审。首轮 5 项 CRITICAL（数学往返损坏、AI 流式/自定义 base_url、导出图片、伪 .docx、关闭丢数据）已全部修复；次轮又发现 JSON/SSE 判别与 autoSave 关闭语义 2 项并修复；终审 **READY**。

**Known gaps（未勾选任务，列为后续）** — 脚注、YAML front matter、文件树重命名/删除、查找下一个/逐个替换、>5MB 大文件护栏、最近文件、部分快捷键（⌘E/⌘K/⌘1–6/⌘H）、mermaid「切回代码」、200KB 大文档性能实测（`tauri build --no-bundle` 已在 macOS 产出 `src-tauri/target/release/mintmd`）。


## [S1] Problem

Typora 是标杆级的 Markdown 写作工具，但已收费；现有免费替代品常在「实时所见即所得」「中文排版」「性能」「AI 能力」「三端一致」上有明显短板。用户需要一款**免费、界面美观、性能好、多平台、集成 AI** 的 Markdown 编辑与阅读软件，用于日常写作、笔记、技术文档。

## [S2] Design

### S2.1 总体架构

| 层 | 选型 | 职责 |
|---|---|---|
| 桌面壳 | Tauri 2 (Rust) | 窗口、文件系统、对话框、持久化、打包分发 |
| UI | React 18 + TypeScript + Vite | 界面、状态、快捷键、面板 |
| 编辑内核 | TipTap 2 (ProseMirror) | WYSIWYG 文档模型、Markdown 序列化 |
| 状态 | Zustand | 全局轻量 store（文档、设置、UI、AI） |
| 高亮 | highlight.js (lowlight) | 代码块语法高亮 |
| 公式 | KaTeX | 行内/块级 LaTeX |
| 图表 | Mermaid | 流程图等图表渲染 |
| 持久化 | tauri-plugin-store | 设置、最近文件、窗口状态、AI 配置 |

目录约定：

```
src/
  app/            # 应用壳、布局、标题栏、快捷键绑定
  editor/         # TipTap 封装、扩展、Markdown 序列化、工具栏
  panels/         # 文件树、大纲、AI 侧栏、查找替换、设置
  export/         # HTML / PDF / Word 导出
  ai/             # AI 客户端、提示词、选区操作
  stores/         # zustand stores
  styles/         # 全局 CSS 变量、主题、编辑器排版
src-tauri/src/    # Rust 命令：文件读写、目录列表、导出辅助
```

### S2.2 编辑体验

**默认模式为 Typora 式 WYSIWYG**：用户直接排版文本，Markdown 标记在失焦或输入规则触发后自动转为富文本外观；光标所在行/块可回退为源码样式以便编辑标记。

- 输入规则（input rules）：`# `→标题、`**`→加粗、`*`→斜体、`~~`→删除线、`` ` ``→行内代码、`> `→引用、`- `/`1. `→列表、`- [ ]`→任务、`|`表格、`---`→分割线、`$$`→公式块、```` ```lang ````→代码块。
- **源码模式**（`Cmd/Ctrl+Shift+P` 切换）：纯文本编辑 Markdown 源码，保存/切换时双向同步（TipTap Markdown 序列化 + 解析）。
- 无双栏实时预览；阅读体验即编辑体验。
- 支持「专注模式」（当前段落高亮其余淡化）与「打字机模式」（当前行固定在视口中央）。

### S2.3 Markdown 能力覆盖

必须支持的块/行内语法：

- 标题 1–6、段落、引用、无序/有序列表、任务列表、分割线
- 粗体、斜体、删除线、下划线、行内代码、行内公式、链接、图片、高亮（`==`）
- 代码块（语言选择 + 高亮 + 复制按钮）
- 表格（增删行列、对齐、Tab 导航）
- 脚注（引用 + 定义）
- 块级公式（`$$...$$`，KaTeX）
- Mermaid 代码块（` ```mermaid `）渲染为图表，可切换回代码
- 目录块 `[TOC]` 由大纲面板提供，正文不强制插入
- YAML front matter（可选显示/编辑，不影响正文）

序列化契约：内部使用 TipTap 文档（ProseMirror JSON）；通过 `markdown-it` 兼容的序列化器输出 CommonMark + GFM + 扩展（脚注、高亮、公式、任务）子集。源码模式下编辑的文本必须能无损往返（round-trip）到 WYSIWYG。

### S2.4 文件与工作区

- 打开/保存/另存为（`.md`、`.markdown`、`.txt`）；自动保存（默认开启，500ms 防抖）。
- **文件树侧栏**：打开文件夹为工作区，支持展开、新建文件/文件夹、重命名、删除（回收站式确认）、拖入打开。
- **多标签页**：每个打开文件一个标签；中键/按钮关闭；未保存指示点；拖拽排序。
- 最近文件列表（启动页/文件菜单）。
- 二进制/大文件（>5MB）只读打开或拒绝，避免卡死。

### S2.5 AI 能力

三处入口：

1. **侧边栏 AI 助手**：对话式，可基于当前文档上下文问答、总结、续写、改写、翻译、生成大纲；「插入到文档」「替换选区」按钮。
2. **选区浮动工具栏**：选中文本后出现，快捷操作——改写、润色、扩写、缩写、翻译（中↔英）、解释、修正语法。
3. **内联补全（低优先级，可选）**：不阻塞 v1 主验收。

配置（设置面板）：

- 供应商：OpenAI 兼容接口（自定义 `base_url`、`api_key`、`model`、`temperature`、`max_tokens`）。
- 支持流式输出（SSE）显示在侧栏。
- Key 仅存本地 store，不上传；请求从 Rust 侧或前端直连（CSP 放行用户配置的 base_url，需在设置保存后动态更新 CSP 或经 Rust 代理）。**契约：AI 网络请求经 Rust `ai_request` 命令代理**，避免 CSP 死角并统一超时/错误处理。

### S2.6 界面与主题

- 视觉：简洁现代留白（类 Typora / Notion / Bear）。低饱和中性色 + 翡翠绿点缀 `#10b981`；大字号正文、舒适行高（1.75）、合理段距。
- 布局：顶栏（菜单、标签、窗口控制）+ 左侧栏（文件树/大纲切换）+ 中央编辑区 + 右侧栏（AI/设置，可折叠）。编辑区正文最大宽度约 820px 居中。
- **浅色 / 深色主题**（跟随系统 + 手动切换），CSS 变量驱动。
- **自定义 CSS**：设置中可粘贴用户样式，注入编辑器与预览。
- 中文排版：默认 UI 字体含 PingFang SC / Microsoft YaHei；正文可选衬线（思源宋体）。
- 设置面板：编辑器（字号、行高、拼写检查开关）、主题、快捷键查看、AI、关于。

### S2.7 导出

- **HTML**：单文件（内联样式）或带资源目录。
- **PDF**：经 Rust/打印管线（`window.print()` 到 PDF 或 headless 渲染），保留标题层级、代码高亮、公式、表格。
- **Word (.docx)**：经 HTML→docx 转换（前端库或 Rust），保留标题/列表/表格/粗斜体。
- 导出对话框选择路径；导出失败要有可见错误提示。

### S2.8 性能

- 冷启动到可输入 < 1.5s（10MB 级文档 < 3s）。
- 输入延迟：连续打字 60fps，无明显回退。
- 大文档（>200KB）启用分段渲染/虚拟化大纲；避免全文 re-render。
- 自动保存与 AI 流式渲染不阻塞输入。

### S2.9 三端与打包

- 目标：macOS（.app/.dmg）、Windows（.msi/.nsis）、Linux（.deb/.AppImage）。
- CI 本地等价命令：`npm run tauri:build`。
- macOS 深色标题栏、Windows 无缝标题栏、Linux 标准装饰；全局快捷键与菜单按平台习惯（Cmd vs Ctrl）。

### S2.10 数据与设置

- 配置文件：`tauri-plugin-store`（`settings.json`、`recent.json`、`ai.json`）。
- 字段契约（设置）：
  - `theme`: `"system" | "light" | "dark"`
  - `fontSize`: number (14–24)
  - `lineHeight`: number (1.5–2.2)
  - `fontFamily`: string
  - `autoSave`: boolean
  - `spellcheck`: boolean
  - `focusMode`: boolean
  - `typewriterMode`: boolean
  - `customCss`: string
- AI 配置：`baseUrl`、`apiKey`、`model`、`temperature`、`maxTokens`。
- 窗口尺寸/位置、侧栏宽度记忆。

### S2.11 快捷键

| 动作 | macOS | Win/Linux |
|---|---|---|
| 新建 | Cmd+N | Ctrl+N |
| 打开 | Cmd+O | Ctrl+O |
| 保存 | Cmd+S | Ctrl+S |
| 另存为 | Cmd+Shift+S | Ctrl+Shift+S |
| 撤销/重做 | Cmd+Z / Cmd+Shift+Z | Ctrl+Z / Ctrl+Y |
| 粗体/斜体/行内代码 | Cmd+B / Cmd+I / Cmd+E | Ctrl+B / Ctrl+I / Ctrl+E |
| 链接 | Cmd+K | Ctrl+K |
| 标题 1–6 | Cmd+1..6 | Ctrl+1..6 |
| 切换源码模式 | Cmd+Shift+P | Ctrl+Shift+P |
| 查找/替换 | Cmd+F / Cmd+H | Ctrl+F / Ctrl+H |
| 专注模式 | Cmd+Shift+F | Ctrl+Shift+F |
| 切换侧栏 | Cmd+B（与粗体冲突时用 Cmd+\） | Ctrl+\ |
| AI 助手 | Cmd+J | Ctrl+J |

（实现时以应用内「快捷键」设置页为最终真源；上表为默认值。）

## [S3] Out of Scope

- 插件市场 / 第三方插件系统（后续阶段）
- 移动端（iOS/Android）、Web 浏览器版
- 多人协作 / 云同步 / 账号体系
- Git 集成、图床上传
- 内联 AI 自动补全（Ghost text）作为 v1 必选项（可作加分项）
- Notion 类块数据库、白板
- 阅读模式 PDF 高级排版（分页控制、脚注页脚）

## Tasks

- [x] T1: 工程骨架 — Tauri 2 + React + Vite + TS 跑通 `tauri:dev`，窗口壳 + 主题变量 — acceptance: 应用启动显示 MintMD 壳层，`tsc` 通过 (covers: S2.1, S2.6)
- [x] T2: 设置与主题系统 — zustand settings store + tauri-plugin-store 持久化，浅/深色主题切换 — acceptance: 切换主题即时生效并重启保留 (covers: S2.6, S2.10)
- [x] T3: TipTap 编辑器内核 — StarterKit + 基础 marks/blocks + 工具栏 + 输入规则 — acceptance: 可输入标题/列表/粗斜体/引用/代码块并所见即所得 (covers: S2.2, S2.3)
- [x] T4: Markdown 序列化 + 源码模式 — 扩展语法解析/序列化与源码模式双向同步 — acceptance: WYSIWYG↔源码往返不丢内容，`Cmd+Shift+P` 切换 (covers: S2.2, S2.3)
- [ ] T5: 富扩展 — 表格、任务列表、图片、链接、脚注、高亮、行内/块级公式(KaTeX)、Mermaid、代码高亮 — acceptance: 各语法在编辑器中正确渲染与编辑 (covers: S2.3)
- [x] T6: 文件系统集成 — 打开/保存/另存为/自动保存 + 多标签 — acceptance: 能打开编辑保存 md，自动保存生效，多标签切换 (covers: S2.4)
- [ ] T7: 文件树侧栏 — 打开文件夹、树形浏览、新建/重命名/删除 — acceptance: 工作区文件树可导航并打开文件 (covers: S2.4)
- [x] T8: 大纲 + 查找替换 — 文档大纲面板、页内查找/替换 — acceptance: 大纲点击跳转标题，查找替换可定位替换 (covers: S2.3, S2.11)
- [x] T9: 专注/打字机模式 + 字数统计 — 模式切换与状态栏字数/阅读时长 — acceptance: 模式切换有视觉反馈，状态栏实时计数 (covers: S2.2)
- [x] T10: AI 基础设施 — 设置面板 AI 配置 + Rust `ai_request` 代理 + SSE 流式 — acceptance: 配置 OpenAI 兼容接口后可流式收到回复 (covers: S2.5)
- [x] T11: AI 侧边栏助手 — 对话 UI + 文档上下文 + 插入/替换文档 — acceptance: 可对话并把回答插入当前文档 (covers: S2.5)
- [x] T12: 选区 AI 工具 — 浮动工具栏：改写/润色/翻译/解释等 — acceptance: 选中文本出现工具栏，执行后替换或插入结果 (covers: S2.5)
- [x] T13: 导出 HTML / PDF / Word — 导出菜单与三种格式 — acceptance: 导出的 HTML/PDF/DOCX 打开后内容与样式基本正确 (covers: S2.7)
- [x] T14: 自定义 CSS + 拼写检查 + 设置面板完善 — acceptance: 自定义 CSS 实时生效，设置项持久化 (covers: S2.6, S2.10)
- [ ] T15: 快捷键体系 + 应用菜单 — 全局默认键位与菜单项 — acceptance: S2.11 表内动作可用 (covers: S2.11)
- [ ] T16: 性能优化 + 大文档 — 防抖、分块渲染、避免全量 re-render — acceptance: 200KB 文档可编辑不卡顿 (covers: S2.8)
- [x] T17: 三端打包配置 — tauri.conf 构建目标、图标、平台细节 — acceptance: `tauri:build` 产物配置齐全，macOS 本地构建成功 (covers: S2.9)
- [x] T18: 回归验证 — 构建/类型/单测/手工冒烟 — acceptance: 测试与构建命令全部通过，记录证据 (covers: 全部)

## Journey log

None
