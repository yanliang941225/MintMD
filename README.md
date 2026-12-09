# MintMD

**免费、好用的 Markdown 编辑器**
基础扎实，打开就能写；图表、画板、AI、剪藏、导出——进阶的也都在手边。

Windows · macOS · Linux

![写作模式](docs/images/01-editor.png)

---

## 首先，它是一个基础很好的 Markdown 编辑器

不引入新语法，不逼你装插件，把 Markdown 写作里每天都用得到的部分做到顺手：

- **输入即排版**：`#` 出标题、`**加粗**`、列表、引用随手就来，和 Typora 一样自然
- **排版够用而不花哨**：表格（拖宽、增删行列、点击即编辑）、任务列表、代码高亮、高亮/下划线、行内与块级公式（KaTeX）、链接、图片
- **写长文顺**：大纲导航、查找替换、多标签、文件树、自动保存、字数统计
- **六套书写样式**：默认 / GitHub / Newsprint / Pixyll / 夜读 / 极简，换个心情继续写
- **细节照顾到**：专注模式（其余段落变淡）、打字机模式（当前行居中）、拼写检查、快捷键全部可改
- **图片随文档走**：粘贴、拖入的图片自动入库，整个文件夹挪走也不丢

---

## 四种模式，切换只在一念之间

| 模式 | macOS | Windows / Linux | 什么时候用 |
| --- | --- | --- | --- |
| **写作** | `⌘⇧E` | `Ctrl+Shift+E` | 所见即所得，输入即排版。日常主战场 |
| **阅读** | `⌘⇧R` | `Ctrl+Shift+R` | 只读沉浸，工具栏退场。审稿、读长文、演示 |
| **源码** | `⌘⇧P` | `Ctrl+Shift+P` | 纯 Markdown 源码，精确到每一个字符 |
| **分栏** | `⌘⇧\` | `Ctrl+Shift+\` | 左源码、右预览，边写边看渲染结果 |

顶部一键切换，随时回来；快捷键可在设置 → 快捷键里改成顺手的。

![阅读模式](docs/images/07-reading.png)

---

## 再往前一步，这些都是白送的

### 🤖 AI 助手——内置的写作搭档

![AI 助手](docs/images/02-ai.png)

**选中文字**就地改写 / 润色 / 扩写 / 缩写 / 译英译中 / 纠错 / 解释；
右侧 Agent 直接下指令——`把第二段改写得更专业`、`画一个用户登录的时序图`、`给当前文档写论文摘要`……
开启 Agent 模式后它能真正动手：改文档、读写文件、执行命令、画图表，结果一键插入文档。

模型随便接：OpenAI 兼容 / Anthropic / 自定义网关，还能挂 MCP 工具与技能。
**不联网也能写**——AI 是加分项，不是前提。

### 📊 图表——写手也画得专业

![思维导图](docs/images/03-mindmap.png)

- **Mermaid**：流程图 / 时序图 / 类图，`/画图` 一句话 AI 直接落到光标处
- **ECharts**：表单填「标题 / 类目 / 数值」即出柱状图 / 折线图 / 饼图；要精细控制也能直接写 JSON
- **思维导图**：大纲一键成图（Markmap），可折叠
- **GraphViz / PlantUML**：写惯了 `dot` / `puml` 的人，原样贴进来就渲染

![数据图表](docs/images/04-chart.png)

### 🎨 画板——UML 一键成图

![画板](docs/images/06-whiteboard.png)

类图 / 时序图 / ER 图 / 流程图元件库，拖拽就位；选中图形拖锚点即连线，自动吸附。
字号、颜色可调，随手导出。

### 🕘 历史——改坏也不怕

![历史对比](docs/images/05-history.png)

每次保存 / 自动保存都留快照。对比视图红绿对照、上下文完整，
哪段用旧版、哪段留新版，**逐块选择合并**，像 git 一样可控。

### 🌐 网页剪藏

粘贴网址 → 页面内嵌预览 → 点选 / 框选 → 一键存为本地 Markdown，图片自动下载入库。

### 📤 导出

Markdown / HTML / PDF / Word，一键带走。

### 🌙 夜读

![夜读模式](docs/images/08-night.png)

深色纸面、文字提亮，标题、引用、代码块都有对比，暗光下读长文不刺眼。

---

## 快速开始

### 下载安装

从 [Releases](../../releases) 下载对应平台安装包：

- macOS：`MintMD_*_universal.dmg`（Intel / Apple Silicon 通用）
- Windows：`.msi` / `.exe`
- Linux：`.AppImage` / `.deb`

#### macOS 提示「已阻止 / 身份不明的开发者」？

App 尚未做 Apple 公证，首次打开会被 Gatekeeper 拦截。把 `MintMD.app` 拖进「应用程序」后，任选一种方式放行：

**方式一：右键打开（推荐，一次生效）**

在「应用程序」中**右键点击**（或按住 `Control` 点击）`MintMD.app` → 选「打开」→ 再次点「打开」。之后双击即可正常启动。

**方式二：终端一条命令（去掉隔离属性）**

```bash
xattr -cr /Applications/MintMD.app
```

**方式三：系统设置放行**

双击被拦截后，打开 系统设置 → 隐私与安全性 → 页面底部会出现「仍要打开」，确认即可。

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
