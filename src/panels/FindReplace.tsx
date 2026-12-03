import { useEffect, useRef, useState } from "react";
import { useUi } from "../stores/ui";
import { getLiveEditor } from "../editor/bridge";
import { editorToMarkdown } from "../editor/MintEditor";
import { preprocessMarkdown } from "../editor/markdown-io";
import { Icon } from "../ui/Icon";

export function FindReplace() {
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
    showToast("已全部替换");
    void html;
  };

  return (
    <div className="find-bar">
      <input
        ref={inputRef}
        className="find-input"
        placeholder="查找"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      />
      <span className="find-count">{query ? `${hits} 处` : ""}</span>
      <input
        className="find-input"
        placeholder="替换为"
        value={replace}
        onChange={(e) => setReplace(e.target.value)}
      />
      <button type="button" className="ghost-btn" onClick={doReplaceAll}>
        全部替换
      </button>
      <button type="button" className="icon-btn" title="关闭查找" aria-label="关闭" onClick={() => setOpen(false)}>
        <Icon name="close" size={15} />
      </button>
    </div>
  );
}
