# MintMD

免费、美观、AI 驱动的 Markdown 编辑与阅读软件。跨 Windows / macOS / Linux。

## 特性

- **Typora 式实时所见即所得**：`#` 变标题、`**` 变粗体，输入即排版
- **源码模式**：`⌘/Ctrl+Shift+P` 切换纯 Markdown 源码
- **完整 Markdown**：标题、列表、任务、表格、代码高亮、脚注、高亮、图片、链接
- **公式与图表**：KaTeX 行内/块级公式，Mermaid 图表
- **文件工作区**：文件树、多标签、自动保存、最近文件
- **大纲与查找替换**
- **专注 / 打字机模式**，字数统计
- **AI 助手**：侧边栏对话 + 选区浮动工具（改写/润色/翻译/纠错），OpenAI 兼容接口可自定义
- **导出**：Markdown / HTML / PDF / Word
- **浅色 / 深色主题** + 自定义 CSS
- **三端打包**：macOS (dmg/app)、Windows (msi/nsis)、Linux (deb/AppImage)

## 技术栈

- [Tauri 2](https://tauri.app)（Rust 桌面壳）
- React 18 + TypeScript + Vite
- [TipTap 2](https://tiptap.dev)（ProseMirror）编辑内核
- KaTeX · Mermaid · highlight.js · Zustand

## 开发

```bash
# 依赖
npm install

# 网页模式（快速调 UI）
npm run dev

# 桌面模式
npm run tauri:dev

# 测试 / 类型 / 构建
npm test
npm run typecheck
npm run build
npm run tauri:build
```

### 环境要求

- Node.js ≥ 20
- Rust ≥ 1.77（`rustup`）
- macOS: Xcode Command Line Tools
- Windows: WebView2 + MSVC Build Tools
- Linux: `webkit2gtk-4.1` 等 Tauri 系统依赖

## 快捷键

| 动作 | macOS | Win/Linux |
|---|---|---|
| 新建 / 打开 / 保存 | ⌘N / ⌘O / ⌘S | Ctrl+N / O / S |
| 粗体 / 斜体 | ⌘B / ⌘I | Ctrl+B / I |
| 查找 | ⌘F | Ctrl+F |
| 源码模式 | ⌘⇧P | Ctrl+Shift+P |
| AI 助手 | ⌘J | Ctrl+J |
| 专注模式 | ⌘⇧B | Ctrl+Shift+B |

## 配置

设置面板可配置主题、字号、自动保存、自定义 CSS 与 AI（`base_url` / `api_key` / `model`）。密钥仅保存在本地。

## License

MIT
