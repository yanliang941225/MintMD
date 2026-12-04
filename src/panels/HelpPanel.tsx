import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";
import { isMacPlatform } from "../app/keymap";

const M = isMacPlatform() ? "⌘" : "Ctrl";

const SHORTCUTS: { keys: string; desc: string }[] = [
  { keys: `${M} + N / O / S`, desc: "新建 / 打开 / 保存" },
  { keys: `${M} + Z / ${M} + ⇧ + Z`, desc: "撤销 / 重做" },
  { keys: `${M} + B / I / U`, desc: "加粗 / 斜体 / 下划线" },
  { keys: `${M} + 1 … ${M} + 6`, desc: "一到六级标题" },
  { keys: `${M} + F`, desc: "查找" },
  { keys: `${M} + J`, desc: "AI 助手" },
  { keys: `${M} + ⇧ + E / P / \\\\`, desc: "写作 / 源码 / 分栏" },
  { keys: "F8 / F9", desc: "专注模式 / 打字机模式" },
  { keys: "F1", desc: "打开本使用说明" },
];

const TIPS: { icon: "edit" | "ai" | "chart" | "fileNew"; title: string; desc: string }[] = [
  {
    icon: "edit",
    title: "输入 / 唤出命令",
    desc: "行首敲 / 打开元素面板：标题、列表、表格、公式、图形…… ↑↓ 选择，回车插入。",
  },
  {
    icon: "ai",
    title: "@ 引用文件 · / 命令",
    desc: "在 AI 输入框敲 @ 引用当前文档或工作区文件；敲 / 使用总结、润色、论文摘要等命令。",
  },
  {
    icon: "chart",
    title: "专业图形",
    desc: "工具栏「图表」或 / 画板：Mermaid、ECharts、时序图、ER 图、UML 元件库，支持 AI 修改。",
  },
  {
    icon: "fileNew",
    title: "导入与剪藏",
    desc: "菜单「导入」把 PDF/Word 转成可编辑 MD；「网页剪藏」打开真实浏览器选段落、图片本地化。",
  },
];

const SYNTAX: { md: string; desc: string }[] = [
  { md: "# 标题", desc: "一到六级标题" },
  { md: "**粗体** *斜体*", desc: "强调文本" },
  { md: "- 项目 / 1. 编号", desc: "列表" },
  { md: "> 引用", desc: "引用块" },
  { md: "`代码` / ``` 代码块 ```", desc: "行内 / 块级代码" },
  { md: "$E=mc^2$ / $$…$$", desc: "行内 / 块级公式" },
  { md: "| 表 | 格 |", desc: "表格" },
  { md: "![图片](路径)", desc: "图片（粘贴/拖拽/截图均可）" },
];

/** Keyboard & usage cheatsheet (menu 帮助 / F1 / ? button). */
export function HelpPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal help-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Icon name="help" size={16} /> {t("help.title")}
          </h2>
          <button
            type="button"
            className="icon-btn"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <Icon name="close" size={15} />
          </button>
        </div>
        <div className="modal-body help-body">
          <section>
            <h3>{t("help.tips")}</h3>
            <div className="help-cards">
              {TIPS.map((tip) => (
                <div key={tip.title} className="help-card">
                  <span className="help-card-icon">
                    <Icon name={tip.icon} size={16} />
                  </span>
                  <div>
                    <b>{tip.title}</b>
                    <p>{tip.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3>{t("help.shortcuts")}</h3>
            <div className="help-grid">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="help-row">
                  <kbd>{s.keys}</kbd>
                  <span>{s.desc}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3>{t("help.syntax")}</h3>
            <div className="help-grid">
              {SYNTAX.map((s) => (
                <div key={s.md} className="help-row">
                  <code>{s.md}</code>
                  <span>{s.desc}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
