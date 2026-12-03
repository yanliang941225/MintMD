import { create } from "zustand";
import type { ChatMessage, ChatSession } from "../types";
import { loadJson, saveJson } from "../lib/persist";

const STORE_KEY = "chatSessions";
const MAX_SESSIONS = 50;
const MAX_MESSAGES_PER_SESSION = 400;

function uid(): string {
  return Math.random().toString(36).slice(2, 11);
}

/** Derive a short title from the first meaningful user message. */
export function autoTitle(messages: ChatMessage[]): string {
  const first = messages.find(
    (m) => m.role === "user" && m.content.trim(),
  );
  if (!first) return "新会话";
  const text = first.content.trim().replace(/\s+/g, " ");
  return text.length > 24 ? `${text.slice(0, 24)}…` : text;
}

export function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "昨天";
  if (days < 7) return `${days} 天前`;
  return new Date(ts).toLocaleDateString();
}

export function dayGroup(ts: number): "今天" | "昨天" | "更早" {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  if (ts >= startOfToday) return "今天";
  if (ts >= startOfYesterday) return "昨天";
  return "更早";
}

interface ChatSessionsState {
  sessions: ChatSession[];
  activeId: string | null;
  ready: boolean;

  init: () => Promise<void>;
  /** Create a fresh session and make it active. */
  createSession: () => string;
  openSession: (id: string) => void;
  renameSession: (id: string, title: string) => void;
  deleteSessions: (ids: string[]) => void;
  clearCurrent: () => void;
  appendMessage: (message: ChatMessage) => void;
  updateMessage: (id: string, patch: Partial<ChatMessage>) => void;
  getActive: () => ChatSession | null;
  search: (query: string) => ChatSession[];
}

function persist(sessions: ChatSession[], activeId: string | null) {
  // Cap history so the store file stays small
  const trimmed = sessions
    .slice(0, MAX_SESSIONS)
    .map((s) => ({
      ...s,
      messages: s.messages.slice(-MAX_MESSAGES_PER_SESSION),
    }));
  void saveJson(STORE_KEY, { sessions: trimmed, activeId });
}

export const useChatSessions = create<ChatSessionsState>((set, get) => ({
  sessions: [],
  activeId: null,
  ready: false,

  init: async () => {
    if (get().ready) return;
    const saved = await loadJson<{ sessions: ChatSession[]; activeId: string | null }>(
      STORE_KEY,
    );
    const sessions = saved?.sessions ?? [];
    const activeId = saved?.activeId ?? sessions[0]?.id ?? null;
    set({ sessions, activeId, ready: true });
    if (!activeId && sessions.length === 0) {
      get().createSession();
    }
  },

  createSession: () => {
    const id = uid();
    const session: ChatSession = {
      id,
      title: "新会话",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    set((s) => {
      const sessions = [session, ...s.sessions];
      persist(sessions, id);
      return { sessions, activeId: id };
    });
    return id;
  },

  openSession: (id) => {
    if (!get().sessions.some((s) => s.id === id)) return;
    set({ activeId: id });
    persist(get().sessions, id);
  },

  renameSession: (id, title) => {
    const trimmed = title.trim().slice(0, 60) || "未命名会话";
    set((s) => {
      const sessions = s.sessions.map((x) =>
        x.id === id ? { ...x, title: trimmed, updatedAt: Date.now() } : x,
      );
      persist(sessions, s.activeId);
      return { sessions };
    });
  },

  deleteSessions: (ids) => {
    const idSet = new Set(ids);
    set((s) => {
      const sessions = s.sessions.filter((x) => !idSet.has(x.id));
      let activeId = s.activeId;
      if (activeId && idSet.has(activeId)) {
        activeId = sessions[0]?.id ?? null;
        if (!activeId) {
          // keep one empty session so the UI never goes dead
          const fresh: ChatSession = {
            id: uid(),
            title: "新会话",
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages: [],
          };
          sessions.push(fresh);
          activeId = fresh.id;
        }
      }
      persist(sessions, activeId);
      return { sessions, activeId };
    });
  },

  clearCurrent: () => {
    const { activeId } = get();
    if (!activeId) return;
    get().deleteSessions([activeId]);
  },

  appendMessage: (message) => {
    set((s) => {
      if (!s.activeId) {
        // no active session — create one
        const id = uid();
        const session: ChatSession = {
          id,
          title: "新会话",
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [message],
        };
        if (message.role === "user") {
          session.title = autoTitle(session.messages);
        }
        const sessions = [session, ...s.sessions];
        persist(sessions, id);
        return { sessions, activeId: id };
      }
      const sessions = s.sessions.map((x) => {
        if (x.id !== s.activeId) return x;
        const messages = [...x.messages, message];
        return {
          ...x,
          messages,
          updatedAt: Date.now(),
          title:
            x.title === "新会话" && message.role === "user"
              ? autoTitle(messages)
              : x.title,
        };
      });
      persist(sessions, s.activeId);
      return { sessions };
    });
  },

  updateMessage: (id, patch) => {
    set((s) => {
      const sessions = s.sessions.map((x) => {
        if (x.id !== s.activeId) return x;
        return {
          ...x,
          messages: x.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
          updatedAt: Date.now(),
        };
      });
      persist(sessions, s.activeId);
      return { sessions };
    });
  },

  getActive: () => {
    const { sessions, activeId } = get();
    return sessions.find((s) => s.id === activeId) ?? null;
  },

  search: (query) => {
    const q = query.trim().toLowerCase();
    const { sessions } = get();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  },
}));
