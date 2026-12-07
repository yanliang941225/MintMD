import { create } from "zustand";
import { ChatMessage, OutlineItem, ViewMode } from "../types";

interface UiState {
  leftPanel: "files" | "outline" | "hidden";
  aiOpen: boolean;
  /** Diagram the user is currently asking AI about. */
  diagramAiContext: { language: string; source: string } | null;
  settingsOpen: boolean;
  viewMode: ViewMode;
  /** History version being compared against the live document (editor-surface diff). */
  compareTarget: { id: string; content: string; label: string } | null;
  /** One-shot draft for the AI input (e.g. prefill "/diagram " from the toolbar). */
  aiDraft: string;
  findOpen: boolean;
  findQuery: string;
  replaceQuery: string;
  outline: OutlineItem[];
  wordCount: number;
  charCount: number;
  toast: string | null;

  setLeftPanel: (p: UiState["leftPanel"]) => void;
  toggleAi: () => void;
  setAiOpen: (open: boolean) => void;
  setDiagramAiContext: (c: { language: string; source: string } | null) => void;
  setSettingsOpen: (open: boolean) => void;
  setViewMode: (mode: ViewMode) => void;
  setCompareTarget: (t: UiState["compareTarget"]) => void;
  /** Open the AI panel and prefill its input once. */
  setAiDraft: (text: string) => void;
  clearAiDraft: () => void;
  setFindOpen: (open: boolean) => void;
  setFindQuery: (q: string) => void;
  setReplaceQuery: (q: string) => void;
  setOutline: (items: OutlineItem[]) => void;
  setCounts: (wordCount: number, charCount: number) => void;
  showToast: (msg: string) => void;
}

export const useUi = create<UiState>((set) => ({
  leftPanel: "files",
  aiOpen: true,
  diagramAiContext: null,
  settingsOpen: false,
  viewMode: "write",
  compareTarget: null,
  aiDraft: "",
  findOpen: false,
  findQuery: "",
  replaceQuery: "",
  outline: [],
  wordCount: 0,
  charCount: 0,
  toast: null,

  setLeftPanel: (p) => set({ leftPanel: p }),
  toggleAi: () => set((s) => ({ aiOpen: !s.aiOpen })),
  setAiOpen: (open) => set({ aiOpen: open }),
  setDiagramAiContext: (c) => set({ diagramAiContext: c, aiOpen: true }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setCompareTarget: (t) => set({ compareTarget: t }),
  setAiDraft: (text) => set({ aiDraft: text, aiOpen: true }),
  clearAiDraft: () => set({ aiDraft: "" }),
  setFindOpen: (open) => set({ findOpen: open }),
  setFindQuery: (q) => set({ findQuery: q }),
  setReplaceQuery: (q) => set({ replaceQuery: q }),
  setOutline: (items) => set({ outline: items }),
  setCounts: (wordCount, charCount) => set({ wordCount, charCount }),
  showToast: (msg) => {
    set({ toast: msg });
    window.setTimeout(() => set({ toast: null }), 2200);
  },
}));

interface AiState {
  messages: ChatMessage[];
  streaming: boolean;
  addMessage: (m: ChatMessage) => void;
  updateMessage: (id: string, patch: Partial<ChatMessage>) => void;
  setStreaming: (v: boolean) => void;
  clear: () => void;
}

export const useAiChat = create<AiState>((set) => ({
  messages: [],
  streaming: false,
  addMessage: (m) => set((s) => ({ messages: [...s.messages, m] })),
  updateMessage: (id, patch) =>
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    })),
  setStreaming: (v) => set({ streaming: v }),
  clear: () => set({ messages: [] }),
}));
