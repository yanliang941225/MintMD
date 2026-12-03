import { useEffect, useRef, useState } from "react";
import { SELECTION_PROMPTS, streamChat } from "../ai/client";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { getLiveEditor } from "../editor/bridge";
import { SelectionAiAction } from "../types";

const LABELS: { id: SelectionAiAction; label: string }[] = [
  { id: "rewrite", label: "改写" },
  { id: "polish", label: "润色" },
  { id: "expand", label: "扩写" },
  { id: "condense", label: "缩写" },
  { id: "translate-en", label: "译英" },
  { id: "translate-zh", label: "译中" },
  { id: "explain", label: "解释" },
  { id: "grammar", label: "纠错" },
];

export function SelectionAiToolbar() {
  const [rect, setRect] = useState<{ top: number; left: number } | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [busy, setBusy] = useState(false);
  const aiConfig = useSettings((s) => s.ai);
  const showToast = useUi((s) => s.showToast);
  const hideTimer = useRef<number>(0);

  useEffect(() => {
    const onSel = () => {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => {
        const ed = getLiveEditor();
        if (!ed) return;
        const { from, to, empty } = ed.state.selection;
        if (empty) {
          setRect(null);
          return;
        }
        const text = ed.state.doc.textBetween(from, to, " ");
        if (!text.trim()) {
          setRect(null);
          return;
        }
        setSelectedText(text);
        try {
          const start = ed.view.coordsAtPos(from);
          const end = ed.view.coordsAtPos(to);
          const top = Math.min(start.top, end.top);
          const left = (start.left + end.right) / 2;
          setRect({ top, left });
        } catch {
          setRect(null);
        }
      }, 30);
    };
    document.addEventListener("selectionchange", onSel);
    return () => {
      document.removeEventListener("selectionchange", onSel);
      window.clearTimeout(hideTimer.current);
    };
  }, []);

  if (!rect || !selectedText) return null;

  const run = async (action: SelectionAiAction) => {
    if (!aiConfig.apiKey) {
      showToast("请先在设置中配置 API Key");
      return;
    }
    const prompt = SELECTION_PROMPTS[action]?.(selectedText);
    if (!prompt) return;

    // Capture the range NOW — by completion time the user may have moved on.
    const ed = getLiveEditor();
    if (!ed) return;
    const capturedFrom = ed.state.selection.from;
    const capturedTo = ed.state.selection.to;

    setBusy(true);
    await streamChat(
      aiConfig,
      [
        {
          role: "system",
          content: "你是写作助手。只输出结果文本，不要额外说明。",
        },
        { role: "user", content: prompt },
      ],
      {
        onDelta: () => {
          /* accumulate in onDone */
        },
        onDone: (full) => {
          const live = getLiveEditor();
          if (live && full) {
            live
              .chain()
              .focus()
              .deleteRange({ from: capturedFrom, to: capturedTo })
              .insertContent(full)
              .run();
            showToast("AI 已替换选区");
          }
          setBusy(false);
          setRect(null);
        },
        onError: (err) => {
          showToast(err);
          setBusy(false);
        },
      },
    );
  };

  return (
    <div
      className="selection-ai-toolbar"
      style={{
        top: Math.max(8, rect.top - 44),
        left: rect.left,
        transform: "translateX(-50%)",
      }}
    >
      {busy && <span className="sel-ai-busy">AI 处理中…</span>}
      {!busy &&
        LABELS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="sel-ai-btn"
            onClick={() => void run(item.id)}
          >
            {item.label}
          </button>
        ))}
    </div>
  );
}
