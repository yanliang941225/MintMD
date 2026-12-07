# MintMD

**免费、美观、AI 驱动的 Markdown 桌面工作台**
写作 · 润色 · 画图 · 剪藏 · 导出，一站完成。

Windows · macOS · Linux

![编辑器](docs/images/01-editor.png)

---

## 为什么选 MintMD

| | 传统编辑器 | 在线 AI 写作 | **MintMD** |
| --- | --- | --- | --- |
| 价格 | 免费 | 订阅制 | **免费** |
| 所见即所得 | 部分 | ✅ | ✅ |
| 内置 AI 助手 | ❌ | ✅ | ✅ |
| 专业图表/白板 | 插件拼凑 | ❌ | ✅ |
| 数据本地保存 | ✅ | ❌ | ✅ |
| 离线可用 | ✅ | ❌ | ✅ |

一句话：**不联网也能写，接上 API 就有个随叫随到的写作搭档。**

---

## 亮点一览

### ✍️ 像 Typora 一样写

输入即排版：`#` 变标题、`**加粗**`、表格、任务列表、高亮……全都是你熟悉的 Markdown。
阅读 / 写作 / 源码 / 分栏 四种视图一键切换，**阅读模式**干净沉浸，**护眼模式**暖色纸感。

### 🤖 AI 是内置的，不是外挂

右侧常驻 Agent：**选中文字**就能改写/润色/扩写/翻译/纠错，或直接下指令——
`/总结`、`/画图`、`/润色`、`/论文摘要`…… 一键即达。
它能真正动文档、跑命令、画图表，不只是聊天。

![AI 助手](docs/images/02-ai.png)

### 📊 图表，写手也能画

Mermaid、ECharts、思维导图、UML 元件库、GraphViz——不需要写复杂配置：

- **思维导图**：大纲自动成图，可折叠
- **数据图表**：表单填「标题/类目/数值」即出柱状图/折线图/饼图；要精细控制也能直接写 ECharts JSON
- **时序图/流程图**：`/画图` 一句话，AI 直接落到文档光标处

![思维导图](docs/images/03-mindmap.png)

![数据图表](docs/images/04-chart.png)

### 🎨 画板：UML 一键成图

类图 / 时序图 / ER 图 / 流程图元件库，拖拽就位；选中图形拖锚点即连线，自动吸附。
字号、颜色可调，随手导出。

![画板](docs/images/06-whiteboard.png)

### 🕘 历史不怕改坏

每次保存/自动保存都留快照。打开对比视图——红绿对照、上下文完整，
哪段用旧版、哪段留新版，**逐块选择合并**，像 git 一样可控。

![历史对比](docs/images/05-history.png)

### 🌐 网页剪藏

粘贴网址 → 页面内嵌预览 → 点选/框选 → 一键存为本地 Markdown，图片自动下载入库。

### 📤 导出不发愁

Markdown / HTML / PDF / Word，一键带走。

---

## 快速开始

### 下载安装

从 [Releases](../../releases) 下载对应平台安装包：

- macOS：`MintMD_*_universal.dmg`（Intel / Apple Silicon 通用）
- Windows：`.msi` / `.exe`
- Linux：`.AppImage` / `.deb`

### 从源码构建

```bash
# 前置：Node 22+ · Rust · 平台 WebView 依赖
npm install

# 开发
npm run tauri:dev

# 打包（macOS + Linux/Docker，Windows 需 CI 或 Windows 机器）
./scripts/build-all.sh
```

### 启用 AI

设置 → AI 模型 → 选一个模板（OpenAI 兼容 / Anthropic）→ 填入 API Key。
用自定义网关也可以。扩展页还能一键接入 MCP 工具与技能。

---

## 技术栈

- [Tauri 2](https://tauri.app) · Rust 桌面壳（体积小、原生性能）
- React 18 · TypeScript · Vite
- [TipTap 2](https://tiptap.dev)（ProseMirror）编辑内核
- KaTeX · Mermaid · ECharts · Markmap · Excalidraw · highlight.js

---

## 反馈与贡献

欢迎提 [Issue](../../issues) / PR。

**我们想解决的就一件事**：让你打开就能写，写完就能发——
不用在「编辑器、AI 对话、画图工具、格式转换」之间来回倒腾，也不用为它们分别付费。
工具退到幕后，你只管把内容写好。
