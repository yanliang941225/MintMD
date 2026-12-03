import { useEffect, useRef, useState } from "react";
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
        {activeCols} 列 × {activeRows} 行{header ? "（含表头）" : ""}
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
                  aria-label={`${c + 1} 列 × ${r + 1} 行`}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="table-picker-form">
        <label>
          行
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
          列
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
          表头行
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
          插入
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
  return (
    <div className="table-actions">
      <span className="table-actions-title">表格</span>
      <button
        type="button"
        className="tb-btn"
        title="在上方插入行"
        aria-label="在上方插入行"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addRowBefore}
        disabled={!can.addRowBefore}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">行↑</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title="在下方插入行"
        aria-label="在下方插入行"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addRowAfter}
        disabled={!can.addRowAfter}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">行↓</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title="在左侧插入列"
        aria-label="在左侧插入列"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addColumnBefore}
        disabled={!can.addColumnBefore}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">列←</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title="在右侧插入列"
        aria-label="在右侧插入列"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.addColumnAfter}
        disabled={!can.addColumnAfter}
      >
        <Icon name="plus" size={14} />
        <span className="tb-label">列→</span>
      </button>
      <span className="tb-sep" />
      <button
        type="button"
        className="tb-btn"
        title="删除当前行"
        aria-label="删除当前行"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.deleteRow}
        disabled={!can.deleteRow}
      >
        <Icon name="delete" size={14} />
        <span className="tb-label">行</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title="删除当前列"
        aria-label="删除当前列"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.deleteColumn}
        disabled={!can.deleteColumn}
      >
        <Icon name="delete" size={14} />
        <span className="tb-label">列</span>
      </button>
      <button
        type="button"
        className="tb-btn"
        title="删除整个表格"
        aria-label="删除表格"
        onMouseDown={(e) => e.preventDefault()}
        onClick={on.deleteTable}
      >
        <Icon name="trash" size={14} />
        <span className="tb-label">表格</span>
      </button>
    </div>
  );
}
