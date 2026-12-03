import { useI18n } from "../i18n";
import { useUi } from "../stores/ui";
import { getLiveEditor } from "../editor/bridge";

export function Outline() {
  const { t } = useI18n();
  const outline = useUi((s) => s.outline);
  return (
    <div className="panel outline-panel">
      <div className="panel-header">
        <span className="panel-title">{t("outline.title")}</span>
      </div>
      <div className="panel-body">
        {outline.length === 0 && (
          <div className="panel-empty">{t("outline.empty")}</div>
        )}
        <nav className="outline-list">
          {outline.map((item) => (
            <button
              key={item.id}
              type="button"
              className="outline-item"
              style={{ paddingLeft: 8 + (item.level - 1) * 12 }}
              onClick={() => {
                const ed = getLiveEditor();
                if (!ed) return;
                ed.commands.focus();
                ed.commands.setTextSelection(item.pos + 1);
                const dom = ed.view.domAtPos(Math.min(item.pos + 1, ed.state.doc.content.size));
                const el = dom.node.nodeType === 1 ? (dom.node as HTMLElement) : dom.node.parentElement;
                el?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <span className="outline-level">H{item.level}</span>
              <span className="outline-text">{item.text || t("outline.emptyHeading")}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
