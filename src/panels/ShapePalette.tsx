import { useState } from "react";
import { Icon } from "../ui/Icon";
import { ShapePreview } from "./ShapePreview";
import { useI18n, type MessageKey } from "../i18n";
import {
  PALETTE_GROUPS,
  nextDropPosition,
  type PaletteItem,
} from "./whiteboard-palette";

/** Left sidebar inside the whiteboard: click a symbol to drop it on canvas. */
export function ShapePalette({
  onInsert,
  onConnectTool,
  connectActive,
}: {
  onInsert: (item: PaletteItem) => void;
  onConnectTool: () => void;
  connectActive: boolean;
}) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <aside className="shape-palette">
      <div className="shape-palette-head">
        <Icon name="chart" size={14} />
        <span>{t("palette.title")}</span>
        <span className="shape-palette-hint">{t("palette.insertHint")}</span>
        <button
          type="button"
          className={`ghost-btn shape-connect${connectActive ? " is-on" : ""}`}
          title={t("palette.connectTool")}
          onClick={onConnectTool}
        >
          <Icon name="link" size={13} />
          {t("palette.connectTool")}
        </button>
      </div>
      <div className="shape-palette-list">
        {PALETTE_GROUPS.map((group) => {
          const isCollapsed = collapsed.has(group.id);
          return (
            <section key={group.id} className="shape-group">
              <button
                type="button"
                className="shape-group-head"
                onClick={() => toggle(group.id)}
              >
                <Icon name={isCollapsed ? "chevronRight" : "chevronDown"} size={12} />
                {t(group.titleKey as MessageKey)}
              </button>
              {!isCollapsed && (
                <div className="shape-grid">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="shape-cell"
                      title={t(item.labelKey as MessageKey)}
                      onClick={() => {
                        onInsert(item);
                      }}
                    >
                      <ShapePreview kind={item.previewKind} />
                      <span className="shape-cell-label">
                        {t(item.labelKey as MessageKey)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </aside>
  );
}

export { nextDropPosition };
