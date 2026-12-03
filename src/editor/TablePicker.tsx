import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { Icon } from "../ui/Icon";

export interface TableSpec {
  rows: number;
  cols: number;
  withHeaderRow: boolean;
}

const GRID_COLS = 10;
const GRID_ROWS = 8;

/**
 * Grid picker (hover a cell to size the table) plus exact numeric inputs.
 * Same interaction pattern users know from Word / Typora.
 */
export function TablePicker({
  onInsert,
  onClose,
}: {
  onInsert: (spec: TableSpec) => void;
  onClose: () => void;
}) {
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const activeRows = hover ? hover.r + 1 : rows;
  const activeCols = hover ? hover.c + 1 : cols;

  return (
    <div className="table-picker" ref={ref}>
      <div className="table-picker-label">
        {t("table.gridLabel", {
          cols: activeCols,
          rows: activeRows,
          header: header ? t("table.withHeader") : "",
        })}
      </div>
      <div
        className="table-picker-grid"
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: GRID_ROWS }).map((_, r) => (
          <div key={r} className="table-picker-row">
            {Array.from({ length: GRID_COLS }).map((_, c) => {
              const on = hover ? r <= hover.r && c <= hover.c : r < rows && c < cols;
              return (
                <button
                  key={c}
                  type="button"
                  className={`table-picker-cell${on ? " is-on" : ""}`}
                  onMouseEnter={() => setHover({ r, c })}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onInsert({ rows: r + 1, cols: c + 1, withHeaderRow: header });
                    onClose();
                  }}
                  aria-label={t("table.gridLabel", { cols: c + 1, rows: r + 1, header: "" })}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="table-picker-form">
        <label>
          {t("table.rows")}
          <input
            type="number"
            min={1}
            max={50}
            value={rows}
            onChange={(e) => setRows(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
          />
        </label>
        <span>×</span>
        <label>
          {t("table.cols")}
          <input
            type="number"
            min={1}
            max={20}
            value={cols}
            onChange={(e) => setCols(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          />
        </label>
        <label className="table-picker-check">
          <input
            type="checkbox"
            checked={header}
            onChange={(e) => setHeader(e.target.checked)}
          />
          {t("table.headerRow")}
        </label>
        <button
          type="button"
          className="primary-btn table-picker-go"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onInsert({ rows, cols, withHeaderRow: header });
            onClose();
          }}
        >
          {t("table.insertBtn")}
        </button>
      </div>
    </div>
  );
}

export interface TableActionsProps {
  /** TipTap table commands */
  can: {
    addRowBefore: boolean;
    addRowAfter: boolean;
    addColumnBefore: boolean;
    addColumnAfter: boolean;
    deleteRow: boolean;
    deleteColumn: boolean;
  };
  on: {
    addRowBefore: () => void;
    addRowAfter: () => void;
    addColumnBefore: () => void;
    addColumnAfter: () => void;
    deleteRow: () => void;
    deleteColumn: () => void;
    deleteTable: () => void;
  };
}

/** Compact row/column actions shown while the caret is inside a table. */
export function TableActions({ can, on }: TableActionsProps) {
  const { t } = useI18n();
  return (
    <div className="table-actions">
      <span className="table-actions-title">{t("table.title")}</span>
      <button
        type="button"
        className="tb-btn"
        title={t("table.addRowAbove")}
        aria-label={t("table.addRowAbove")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addRowBefore}
        disabled={!can.addRowBefore}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">{t("table.rowUp")}</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title={t("table.addRowBelow")}
        aria-label={t("table.addRowBelow")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addRowAfter}
        disabled={!can.addRowAfter}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">{t("table.rowDown")}</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title={t("table.addColLeft")}
        aria-label={t("table.addColLeft")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addColumnBefore}
        disabled={!can.addColumnBefore}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">{t("table.colLeft")}</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title={t("table.addColRight")}
        aria-label={t("table.addColRight")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addColumnAfter}
        disabled={!can.addColumnAfter}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">{t("table.colRight")}</span>
      </button>
      <span className="tb-sep" />
      <button
        type="button"
        className="tb-btn"
        title={t("table.delRow")}
        aria-label={t("table.delRow")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.deleteRow}
        disabled={!can.deleteRow}
      >
        <Icon name="delete" size={14} />
        <span className="tb-label">{t("table.row")}</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title={t("table.delCol")}
        aria-label={t("table.delCol")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.deleteColumn}
        disabled={!can.deleteColumn}
      >
        <Icon name="delete" size={14} />
        <span className="tb-label">{t("table.col")}</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title={t("table.delTable")}
        aria-label={t("table.delTable")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.deleteTable}
      >
        <Icon name="trash" size={14} />
        <span className="tb-label">{t("table.word")}</span>
      </button>
    </div>
  );
}
