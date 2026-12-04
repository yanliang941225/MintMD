import { useMemo, useState } from "react";
import { Icon } from "../ui/Icon";
import { useI18n } from "../i18n";
import { useUi } from "../stores/ui";
import { getLiveEditor } from "../editor/bridge";
import {
  buildOutlineTree,
  expandableIds,
  flattenOutline,
} from "../lib/outline-tree";

const LEVEL_OPTIONS = [1, 2, 3, 4, 5, 6] as const;

export function Outline() {
  const { t } = useI18n();
  const outline = useUi((s) => s.outline);
  const [maxLevel, setMaxLevel] = useState<number>(6);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const tree = useMemo(
    () => buildOutlineTree(outline, maxLevel),
    [outline, maxLevel],
  );
  const rows = useMemo(() => flattenOutline(tree, collapsed), [tree, collapsed]);

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const collapseAll = () => setCollapsed(new Set(expandableIds(tree)));
  const expandAll = () => setCollapsed(new Set());

  const jumpTo = (pos: number) => {
    const ed = getLiveEditor();
    if (!ed) return;
    ed.commands.focus();
    ed.commands.setTextSelection(pos + 1);
    const dom = ed.view.domAtPos(Math.min(pos + 1, ed.state.doc.content.size));
    const el =
      dom.node.nodeType === 1
        ? (dom.node as HTMLElement)
        : dom.node.parentElement;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="panel outline-panel">
      <div className="panel-header outline-head">
        <select
          className="outline-depth"
          value={maxLevel}
          title={t("outline.depth")}
          aria-label={t("outline.depth")}
          onChange={(e) => setMaxLevel(Number(e.target.value))}
        >
          <option value={99}>{t("outline.allLevels")}</option>
          {LEVEL_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {t("outline.upToLevel", { n })}
            </option>
          ))}
        </select>
        <div className="seg-group" role="group" aria-label={t("outline.title")}>
          <button
            type="button"
            className="seg-btn is-label"
            title={t("outline.collapseAll")}
            aria-label={t("outline.collapseAll")}
            onClick={collapseAll}
          >
            <Icon name="collapseAll" size={12} />
            {t("outline.collapseShort")}
          </button>
          <button
            type="button"
            className="seg-btn is-label"
            title={t("outline.expandAll")}
            aria-label={t("outline.expandAll")}
            onClick={expandAll}
          >
            <Icon name="expandAll" size={12} />
            {t("outline.expandShort")}
          </button>
        </div>
      </div>
      <div className="panel-body">
        {outline.length === 0 && (
          <div className="panel-empty">{t("outline.empty")}</div>
        )}
        <nav className="outline-tree">
          {rows.map(({ node, depth, hasChildren }) => (
            <div
              key={node.id}
              className="outline-row"
              data-level={node.level}
              style={{ paddingLeft: 6 + depth * 14 }}
            >
              <button
                type="button"
                className={`outline-twisty${hasChildren ? "" : " is-empty"}${
                  hasChildren && !collapsed.has(node.id) ? " is-open" : ""
                }`}
                title={
                  hasChildren
                    ? collapsed.has(node.id)
                      ? t("outline.expandNode")
                      : t("outline.collapseNode")
                    : ""
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasChildren) toggle(node.id);
                }}
              >
                {hasChildren ? (
                  <Icon
                    name={collapsed.has(node.id) ? "chevronRight" : "chevronDown"}
                    size={11}
                  />
                ) : null}
              </button>
              <button
                type="button"
                className="outline-item"
                onClick={() => jumpTo(node.pos)}
              >
                <span className="outline-level">H{node.level}</span>
                <span className="outline-text">
                  {node.text || t("outline.emptyHeading")}
                </span>
              </button>
            </div>
          ))}
        </nav>
      </div>
    </div>
  );
}
