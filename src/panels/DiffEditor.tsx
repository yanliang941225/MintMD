import { useMemo, useState } from "react";
import { useI18n } from "../i18n";
import { Icon } from "../ui/Icon";
import { applyHunkChoices, diffLines, toHunks } from "../lib/diff";

export interface DiffEditorProps {
  /** History side. */
  oldText: string;
  /** Live document side. */
  newText: string;
  label: string;
  onApply: (merged: string) => void;
  onClose: () => void;
  onUseAllOld: () => void;
}

type Choice = "old" | "new";

type Row =
  | { kind: "ctx"; text: string }
  | { kind: "old"; text: string; hunkId: number }
  | { kind: "new"; text: string; hunkId: number }
  | { kind: "gap"; id: number; count: number };

const GAP_THRESHOLD = 8;
const GAP_LEAD = 3;

/**
 * Inline document diff rendered inside the editor surface.
 * Full document with surrounding context; long identical stretches
 * collapse to an expandable gap. Each change block can take the
 * history side or the current side.
 */
export function DiffEditor({
  oldText,
  newText,
  label,
  onApply,
  onClose,
  onUseAllOld,
}: DiffEditorProps) {
  const { t } = useI18n();
  const ops = useMemo(() => diffLines(oldText, newText), [oldText, newText]);
  const hunks = useMemo(() => toHunks(ops), [ops]);
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const rows = useMemo(() => {
    const out: Row[] = [];
    let gapId = 0;
    let hunkId = -1;
    let i = 0;
    while (i < ops.length) {
      const op = ops[i];
      if (op.type === "equal") {
        const lines = op.lines;
        gapId++;
        if (lines.length > GAP_THRESHOLD && !expanded.has(gapId)) {
          for (let k = 0; k < GAP_LEAD; k++)
            out.push({ kind: "ctx", text: lines[k] });
          out.push({ kind: "gap", id: gapId, count: lines.length - GAP_LEAD * 2 });
          for (let k = lines.length - GAP_LEAD; k < lines.length; k++)
            out.push({ kind: "ctx", text: lines[k] });
        } else {
          for (const text of lines) out.push({ kind: "ctx", text });
        }
        i++;
        continue;
      }
      hunkId++;
      while (i < ops.length && ops[i].type !== "equal") {
        const kind = ops[i].type === "del" ? "old" : "new";
        for (const text of ops[i].lines) out.push({ kind, text, hunkId });
        i++;
      }
    }
    return out;
  }, [ops, expanded]);

  const takenOld = hunks.filter((h) => choices[h.id] === "old").length;

  return (
    <div className="diff-editor">
      <div className="diff-editor-head">
        <span className="diff-editor-label">
          <Icon name="refresh" size={13} /> {label}
        </span>
        <span className="diff-summary">
          {t("history.diffSummary", { n: hunks.length, m: takenOld })}
        </span>
        <div className="diff-actions">
          {hunks.length > 1 && (
            <button
              type="button"
              className="ghost-btn"
              onClick={() =>
                setChoices(
                  Object.fromEntries(hunks.map((h) => [h.id, "old" as const])),
                )
              }
            >
              {t("history.allHistory")}
            </button>
          )}
          <button type="button" className="ghost-btn" onClick={onUseAllOld}>
            {t("history.restore")}
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => onApply(applyHunkChoices(ops, choices))}
          >
            {t("history.applySelection")}
          </button>
          <button type="button" className="ghost-btn" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
      </div>

      {/* Not .mint-prose: its `margin: 0 auto` cancels flex stretch and
          shrink-wraps the body to the longest line mid-page. */}
      <div className="diff-editor-body">
        {rows.map((row, idx) => {
          if (row.kind === "gap") {
            return (
              <button
                key={`g${row.id}`}
                type="button"
                className="diff-gap"
                onClick={() =>
                  setExpanded((s) => {
                    const n = new Set(s);
                    n.add(row.id);
                    return n;
                  })
                }
              >
                ⋯ {t("history.expandContext", { n: row.count })}
              </button>
            );
          }
          if (row.kind === "ctx") {
            return (
              <div key={idx} className="diff-row is-ctx">
                <span className="diff-gutter" />
                <span className="diff-text">{row.text || " "}</span>
              </div>
            );
          }
          const pick = choices[row.hunkId] ?? "new";
          const taken = pick === row.kind;
          return (
            <div
              key={idx}
              className={`diff-row is-${row.kind}${taken ? " is-taken" : ""}`}
            >
              <span className="diff-gutter">{row.kind === "old" ? "−" : "+"}</span>
              <span className="diff-text">{row.text || " "}</span>
              {row.kind === "new" && (
                <span className="diff-pick">
                  <button
                    type="button"
                    className={`diff-pick-btn${pick === "old" ? " is-active" : ""}`}
                    onClick={() =>
                      setChoices((c) => ({ ...c, [row.hunkId]: "old" }))
                    }
                  >
                    {t("history.useHistory")}
                  </button>
                  <button
                    type="button"
                    className={`diff-pick-btn${pick === "new" ? " is-active" : ""}`}
                    onClick={() =>
                      setChoices((c) => ({ ...c, [row.hunkId]: "new" }))
                    }
                  >
                    {t("history.keepCurrent")}
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
