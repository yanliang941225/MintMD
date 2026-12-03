import { useMemo, useState } from "react";
import { Icon } from "../ui/Icon";
import {
  dayGroup,
  formatRelativeTime,
  useChatSessions,
} from "../stores/chat-sessions";
import { useI18n } from "../i18n";

/**
 * Slide-over panel inside the AI sidebar: browse / switch / batch-delete
 * saved conversations. Never steals editor width.
 */
export function SessionDrawer({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const sessions = useChatSessions((s) => s.sessions);
  const activeId = useChatSessions((s) => s.activeId);
  const openSession = useChatSessions((s) => s.openSession);
  const renameSession = useChatSessions((s) => s.renameSession);
  const deleteSessions = useChatSessions((s) => s.deleteSessions);

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? sessions.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.messages.some((m) => m.content.toLowerCase().includes(q)),
        )
      : sessions;
    // pinned first, then by recency
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  }, [sessions, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const s of filtered) {
      const g = dayGroup(s.updatedAt);
      const list = map.get(g) ?? [];
      list.push(s);
      map.set(g, list);
    }
    return ["今天", "昨天", "更早"]
      .filter((g) => map.has(g))
      .map((g) => ({ group: g, items: map.get(g)! }));
  }, [filtered]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected =
    filtered.length > 0 && filtered.every((s) => selected.has(s.id));

  return (
    <div className="session-drawer">
      <div className="session-drawer-head">
        <button
          type="button"
          className="icon-btn"
          title={t("common.close")}
          aria-label={t("common.close")}
          onClick={onClose}
        >
          <Icon name="chevronLeft" size={15} />
        </button>
        <span className="session-drawer-title">{t("sessions.title")}</span>
        <button
          type="button"
          className="ghost-btn session-select-all"
          onClick={() => {
            setSelected(allSelected ? new Set() : new Set(filtered.map((s) => s.id)));
          }}
        >
          {allSelected ? t("sessions.clearSelection") : t("sessions.selectAll")}
        </button>
      </div>

      <div className="session-search">
        <Icon name="search" size={14} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("sessions.search")}
        />
      </div>

      <div className="session-list">
        {grouped.length === 0 && (
          <div className="panel-empty">{t("sessions.empty")}</div>
        )}
        {grouped.map(({ group, items }) => (
          <div key={group} className="session-group">
            <div className="session-group-label">{group}</div>
            {items.map((s) => (
              <div
                key={s.id}
                className={`session-row${s.id === activeId ? " is-active" : ""}${
                  selected.has(s.id) ? " is-selected" : ""
                }`}
              >
                <input
                  type="checkbox"
                  className="session-check"
                  checked={selected.has(s.id)}
                  onChange={() => toggleSelect(s.id)}
                  aria-label={t("sessions.selectItem")}
                />
                <button
                  type="button"
                  className="session-main"
                  onClick={() => {
                    openSession(s.id);
                    onClose();
                  }}
                  onDoubleClick={() => {
                    setEditingId(s.id);
                    setDraftTitle(s.title);
                  }}
                >
                  {editingId === s.id ? (
                    <input
                      className="session-rename"
                      value={draftTitle}
                      autoFocus
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onBlur={() => {
                        renameSession(s.id, draftTitle);
                        setEditingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          renameSession(s.id, draftTitle);
                          setEditingId(null);
                        } else if (e.key === "Escape") {
                          setEditingId(null);
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <>
                      <span className="session-title" title={s.title}>
                        {s.title}
                      </span>
                      <span className="session-meta">
                        {formatRelativeTime(s.updatedAt)} · {s.messages.length}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="icon-btn session-del"
                  title={t("sessions.deleteOne")}
                  aria-label={t("sessions.deleteOne")}
                  onClick={() => deleteSessions([s.id])}
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="session-drawer-foot">
        <button
          type="button"
          className="ghost-btn"
          disabled={selected.size === 0}
          onClick={() => {
            deleteSessions([...selected]);
            setSelected(new Set());
          }}
        >
          {t("sessions.deleteSelected", { count: selected.size })}
        </button>
      </div>
    </div>
  );
}
