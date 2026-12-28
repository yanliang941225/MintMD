import { useEffect, useRef, useState } from "react";
import { completeOnce } from "../ai/client";
import { beforeAiEdit } from "../ai/doc-edit";
import { useI18n, type MessageKey } from "../i18n";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { useWorkspace } from "../stores/workspace";
import { getLiveEditor, isProgrammaticSelection, setProgrammaticSelection } from "../editor/bridge";
import { SelectionAiAction } from "../types";

const LABELS: { id: SelectionAiAction; label: MessageKey; prompt: (s: string) => string }[] = [
  { id: "rewrite", label: "selAI.rewrite", prompt: (s) => `请改写以下文本，保持原意，使表达更流畅自然：\n\n${s}` },
  { id: "polish", label: "selAI.polish", prompt: (s) => `请润色以下文本，提升文采与节奏，但不要改变事实：\n\n${s}` },
  { id: "expand", label: "selAI.expand", prompt: (s) => `请扩写以下文本，补充细节与论据，保持风格一致：\n\n${s}` },
  { id: "condense", label: "selAI.condense", prompt: (s) => `请压缩以下文本，保留核心信息，删除冗余：\n\n${s}` },
  { id: "translate-en", label: "selAI.translateEn", prompt: (s) => `请将以下文本翻译为英文，保持 Markdown 格式：\n\n${s}` },
  { id: "translate-zh", label: "selAI.translateZh", prompt: (s) => `请将以下文本翻译为中文，保持 Markdown 格式：\n\n${s}` },
  { id: "explain", label: "selAI.explain", prompt: (s) => `请用通俗的语言解释以下文本的含义：\n\n${s}` },
  { id: "grammar", label: "selAI.grammar", prompt: (s) => `请修正以下文本的语法和错别字，只输出修正后的文本：\n\n${s}` },
];

export function SelectionAiToolbar() {
  const { t } = useI18n();
  const [rect, setRect] = useState<{ top: number; left: number } | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [busy, setBusy] = useState(false);
  const showToast = useUi((s) => s.showToast);
  const settingsOpen = useUi((s) => s.settingsOpen);
  const compareTarget = useUi((s) => s.compareTarget);
  const viewMode = useSettings((s) => s.settings.viewMode);
  const activeId = useWorkspace((s) => s.activeId);
  const hideTimer = useRef<number>(0);

  // Switching context must dismiss the floating bar — a stale selection in
  // the editor state is not visible any more, so keep showing it is a bug.
  useEffect(() => {
    setRect(null);
  }, [viewMode, activeId, settingsOpen, compareTarget]);

  useEffect(() => {
    const onSel = () => {
      // Find navigation selects matches programmatically — never pop the
      // AI toolbar for those. Consume the flag here (selectionchange
      // fires async, after the jump); the timeout in FindReplace is the
      // fallback when the selection did not actually change.
      if (isProgrammaticSelection()) {
        setProgrammaticSelection(false);
        window.clearTimeout(hideTimer.current);
        setRect(null);
        return;
      }
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => {
        const ed = getLiveEditor();
        if (!ed) return;
        // the editing surface must actually be on screen
        const host = ed.view.dom as HTMLElement;
        if (!host.isConnected || host.offsetParent === null) {
          setRect(null);
          return;
        }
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
    const profile = useSettings.getState().ai.profiles.find(
      (p) => p.id === useSettings.getState().ai.activeProfileId,
    );
    if (!profile?.apiKey) {
      showToast(t("toast.aiNeedKey"));
      return;
    }
    const spec = LABELS.find((l) => l.id === action);
    if (!spec) return;

    const ed = getLiveEditor();
    if (!ed) return;
    const capturedFrom = ed.state.selection.from;
    const capturedTo = ed.state.selection.to;

    setBusy(true);
    try {
      const full = await completeOnce(
        profile,
        "你是写作助手。只输出结果文本，不要额外说明。",
        spec.prompt(selectedText),
        () => undefined,
      );
      const live = getLiveEditor();
      if (live && full) {
        const guard = beforeAiEdit("AI 改写前");
        live
          .chain()
          .focus()
          .deleteRange({ from: capturedFrom, to: capturedTo })
          .insertContent(full)
          .run();
        showToast(t("toast.aiReplace"), {
          label: t("ai.undo"),
          run: () => guard?.undo(),
        });
      }
    } catch (e) {
      showToast(String(e));
    } finally {
      setBusy(false);
      setRect(null);
    }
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
      {busy && <span className="sel-ai-busy">{t("selAI.busy")}</span>}
      {!busy &&
        LABELS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="sel-ai-btn"
            onClick={() => void run(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
    </div>
  );
}
