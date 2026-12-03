import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { useUi } from "../stores/ui";
import { getLiveEditor } from "../editor/bridge";
import { editorToMarkdown } from "../editor/MintEditor";
import { preprocessMarkdown } from "../editor/markdown-io";
import { Icon } from "../ui/Icon";

export function FindReplace() {
  const { t } = useI18n();
  const open = useUi((s) => s.findOpen);
  const setOpen = useUi((s) => s.setFindOpen);
  const query = useUi((s) => s.findQuery);
  const setQuery = useUi((s) => s.setFindQuery);
  const replace = useUi((s) => s.replaceQuery);
  const setReplace = useUi((s) => s.setReplaceQuery);
  const showToast = useUi((s) => s.showToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const [hits, setHits] = useState<number>(0);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const ed = getLiveEditor();
    if (!ed || !query) {
      setHits(0);
      return;
    }
    const text = editorToMarkdown(ed);
    const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    setHits(text.match(re)?.length ?? 0);
  }, [query]);

  if (!open) return null;

  const doReplaceAll = () => {
    const ed = getLiveEditor();
    if (!ed || !query) return;
    const html = ed.getHTML();
    const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    // Replace in markdown source for fidelity
    const md = editorToMarkdown(ed).replace(re, replace);
    ed.commands.setContent(preprocessMarkdown(md), true);
    showToast(t("toast.replaced"));
    void html;
  };

  return (
    <div className="find-bar">
      <input
        ref={inputRef}
        className="find-input"
        placeholder={t("find.find")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      />
      <span className="find-count">{query ? t("find.matches", { count: hits }) : ""}</span>
      <input
        className="find-input"
        placeholder={t("find.replace")}
        value={replace}
        onChange={(e) => setReplace(e.target.value)}
      />
      <button type="button" className="ghost-btn" onClick={doReplaceAll}>
        {t("find.replaceAll")}
      </button>
      <button type="button" className="icon-btn" title={t("find.close")} aria-label={t("common.close")} onClick={() => setOpen(false)}>
        <Icon name="close" size={15} />
      </button>
    </div>
  );
}
