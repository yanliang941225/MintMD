import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useI18n } from "../i18n";
import { useSettings } from "../stores/settings";
import { useWorkspace } from "../stores/workspace";
import { useUi } from "../stores/ui";
import { useChatSessions } from "../stores/chat-sessions";
import { SessionDrawer } from "./SessionDrawer";
import { getLiveEditor } from "../editor/bridge";
import {
  commandsWithSkills,
  filterCommands,
  matchSlashToken,
  replaceSlashToken,
  type AiCommand,
} from "../ai/writing-commands";
import { loadMcpTools, skillsToPrompt } from "../ai/mcp";
import { beforeAiEdit } from "../ai/doc-edit";
import type { ToolSchema } from "../ai/providers";
import { findTool } from "../ai/tools";
import { collectMentionItems, resolveMentions, type MentionItem } from "../ai/mentions";
import { editorToMarkdown } from "../editor/MintEditor";
import {
  buildSystemPrompt,
  cancelAgentTurn,
  runAgentTurn,
  type AgentHostContext,
} from "../ai/agent";
import { chatToWire } from "../ai/providers";
import type { ChatAttachment, ChatImage, ChatMessage, ToolCallRecord } from "../types";
import { activeModelOf, modelLabelOf } from "../types";
import {
  attachmentsToPromptText,
  filesToAttachments,
  formatSize,
} from "../ai/attachments";
import { Icon } from "../ui/Icon";
import { usePanelResize } from "../ui/use-panel-resize";
import { Foldable } from "../ui/Foldable";
import { renderAiMarkdown, summarizeToolArgs } from "../lib/ai-markdown";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

/** Stable empty array so zustand selectors never return a fresh reference. */
const EMPTY_MESSAGES: ChatMessage[] = [];

/** Tokens that get a distinct look inside the composer (`/cmd`, `@file`). */
const TOKEN_RE = /((?:^|\s)[／/][^\s]*)|(@[^\s@]+)/g;

function HighlightedInput({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    const i = m.index ?? 0;
    if (i > last) nodes.push(text.slice(last, i));
    const full = m[0];
    const lead = /^\s/.test(full) ? full[0] : "";
    const body = full.slice(lead.length);
    if (lead) nodes.push(lead);
    nodes.push(
      <span key={i} className={m[1] ? "tok tok-slash" : "tok tok-mention"}>
        {body}
      </span>,
    );
    last = i + full.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return (
    <div className="ai-input-highlight" aria-hidden="true">
      {nodes}
      {"\n"}
    </div>
  );
}

/**
 * One tool call. Collapsed to a single header row by default so a batch of
 * commands doesn't push the final answer off-screen. Live / failing calls
 * stay open; the header toggles details (purpose, arguments, result).
 */
function ToolCallCard({ tc }: { tc: ToolCallRecord }) {
  const { t } = useI18n();
  const live =
    tc.status === "running" ||
    tc.status === "awaiting-permission" ||
    tc.status === "error";
  const [forced, setForced] = useState<boolean | null>(null);
  const open = forced ?? live;

  const summary = summarizeToolArgs(tc.name, tc.args ?? {});
  const kindLabel = findTool(tc.name)?.label;
  const statusLabel =
    tc.status === "awaiting-permission"
      ? t("ai.toolWaiting")
      : tc.status === "running"
        ? t("ai.toolRunning")
        : tc.status === "done"
          ? t("ai.toolDone")
          : tc.status === "error"
            ? t("ai.toolFailed")
            : tc.status === "denied"
              ? t("ai.toolDenied")
              : t("ai.toolPending");

  return (
    <div
      className={`tool-card is-${tc.status}${open ? " is-open" : ""}`}
      title={tc.error || tc.result || ""}
    >
      <button
        type="button"
        className="tool-card-head"
        aria-expanded={open}
        onClick={() => setForced(!open)}
      >
        <span className="tool-card-dot" />
        <span className="tool-card-name">
          {kindLabel && <span className="tool-card-kind">{kindLabel}</span>}
          <span className="tool-card-title">{summary?.title || tc.name}</span>
        </span>
        <span className="tool-card-status">{statusLabel}</span>
        <Icon name="chevronDown" size={12} className="tool-card-chevron" />
      </button>
      {open && (
        <div className="tool-card-body">
          {summary?.detail && (
            <div className="tool-card-detail">{summary.detail}</div>
          )}
          {Object.keys(tc.args ?? {}).length > 0 && (
            <Foldable
              className="tool-card-args"
              collapsedHeight={36}
              expandLabel={t("ai.toolArgs")}
              collapseLabel={t("ai.collapse")}
            >
              <code>{JSON.stringify(tc.args)}</code>
            </Foldable>
          )}
          {tc.result && (
            <Foldable
              className="tool-card-result"
              collapsedHeight={48}
              expandLabel={t("ai.expand")}
              collapseLabel={t("ai.collapse")}
            >
              <pre>{tc.result}</pre>
            </Foldable>
          )}
          {tc.error && (
            <Foldable
              className="tool-card-result is-error"
              collapsedHeight={40}
              expandLabel={t("ai.expand")}
              collapseLabel={t("ai.collapse")}
            >
              <pre>{tc.error}</pre>
            </Foldable>
          )}
        </div>
      )}
    </div>
  );
}

export interface PermissionPrompt {
  kind: string;
  label: string;
  args: Record<string, unknown>;
  resolve: (allow: boolean, remember: boolean) => void;
}

export function AiSidebar() {
  const { t } = useI18n();
  const open = useUi((s) => s.aiOpen);
  const showToast = useUi((s) => s.showToast);
  const messages = useChatSessions(
    (s) => s.sessions.find((x) => x.id === s.activeId)?.messages ?? EMPTY_MESSAGES,
  );
  const activeId = useChatSessions((s) => s.activeId);
  const activeSession = useChatSessions((s) =>
    s.sessions.find((x) => x.id === s.activeId) ?? null,
  );
  void activeId;
  const appendMessage = useChatSessions((s) => s.appendMessage);
  const updateMessage = useChatSessions((s) => s.updateMessage);
  const createSession = useChatSessions((s) => s.createSession);
  const clearCurrent = useChatSessions((s) => s.clearCurrent);
  const [showSessions, setShowSessions] = useState(false);
  const [showPerms, setShowPerms] = useState(false);
  const [showModel, setShowModel] = useState(false);
  const modelRef = useRef<HTMLDivElement>(null);
  /** Live editor selection — chat targets this when non-null. */
  const [sel, setSel] = useState<{ from: number; to: number; text: string } | null>(null);
  const selIgnored = useRef(false);
  /** Assistant message id → captured replace range. */
  const [selTargets, setSelTargets] = useState<Record<string, { from: number; to: number }>>({});
  /** Assistant message id → one-shot undo of that message's document edit. */
  const [aiUndo, setAiUndo] = useState<Record<string, () => void>>({});
  const ai = useSettings((s) => s.ai);
  const setAi = useSettings((s) => s.setAi);
  const aiSidebarWidth = useSettings((s) => s.settings.aiSidebarWidth);
  const setSetting = useSettings((s) => s.setSetting);
  const panelResize = usePanelResize({
    side: "right",
    width: aiSidebarWidth,
    setWidth: (w) => setSetting("aiSidebarWidth", w),
    min: 300,
    max: 860,
    defaultWidth: 320,
  });
  const perms = ai.permissions;
  const patchPerms = (patch: Partial<typeof perms>) =>
    setAi({ permissions: { ...perms, ...patch } });
  const [input, setInput] = useState("");
  // External one-shot drafts (toolbar 「AI 生成图形」 pre-fills /diagram)
  const aiDraft = useUi((s) => s.aiDraft);
  const clearAiDraft = useUi((s) => s.clearAiDraft);
  useEffect(() => {
    if (!aiDraft) return;
    setInput(aiDraft);
    clearAiDraft();
  }, [aiDraft, clearAiDraft]);
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<{ id: string; text: string }[]>([]);
  const [pendingPerm, setPendingPerm] = useState<PermissionPrompt | null>(null);
  /** Set by 终止; send() skips the insert + queue drain when it is up. */
  const stopRef = useRef(false);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionItems, setMentionItems] = useState<MentionItem[]>([]);
  const [acIndex, setAcIndex] = useState(0);
  const acIndexRef = useRef(0);
  acIndexRef.current = acIndex;
  const diagramCtx = useUi((s) => s.diagramAiContext);
  const setDiagramCtx = useUi((s) => s.setDiagramAiContext);
  const listRef = useRef<HTMLDivElement>(null);
  const activeDocName = useWorkspace(
    (s) => s.getActive()?.name ?? s.getActive()?.path?.split(/[/\\]/).pop() ?? null,
  );
  const activeDocId = useWorkspace((s) => s.getActive()?.id ?? null);
  const prevDocId = useRef<string | null>(null);
  const permRef = useRef<HTMLSpanElement>(null);
  const diagramRef = useRef<HTMLDivElement>(null);

  // click outside the permission popover / model menu closes it
  useEffect(() => {
    if (!showPerms && !showModel) return;
    const onDoc = (e: MouseEvent) => {
      if (permRef.current && !permRef.current.contains(e.target as Node)) {
        setShowPerms(false);
      }
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setShowModel(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [showPerms, showModel]);

  // Clicking anywhere outside the "current diagram" context card dismisses it,
  // instead of leaving it pinned until the × button is tapped.
  useEffect(() => {
    if (!diagramCtx) return;
    const onDoc = (e: MouseEvent) => {
      if (diagramRef.current && !diagramRef.current.contains(e.target as Node)) {
        setDiagramCtx(null);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [diagramCtx, setDiagramCtx]);

  // Track the editor selection so chat can target it
  useEffect(() => {
    let timer = 0;
    const onSel = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (selIgnored.current) return;
        const ed = getLiveEditor();
        if (!ed) {
          setSel(null);
          return;
        }
        const { from, to, empty } = ed.state.selection;
        if (empty || from === to) {
          setSel(null);
          return;
        }
        const text = ed.state.doc.textBetween(from, to, " ");
        if (!text.trim()) {
          setSel(null);
          return;
        }
        setSel({ from, to, text });
      }, 40);
    };
    document.addEventListener("selectionchange", onSel);
    return () => {
      document.removeEventListener("selectionchange", onSel);
      window.clearTimeout(timer);
    };
  }, []);

  const fileRef = useRef<HTMLInputElement>(null);

  const profile = useMemo(
    () => ai.profiles.find((p) => p.id === ai.activeProfileId) ?? ai.profiles[0],
    [ai.profiles, ai.activeProfileId],
  );

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, pendingPerm]);

  // Switching the document must NOT reset the conversation — just note it
  // so the user knows the agent now targets the new file. Compare by id
  // because two untitled docs can share the same display name.
  useEffect(() => {
    if (prevDocId.current === null) {
      prevDocId.current = activeDocId;
      return;
    }
    if (activeDocId && activeDocId !== prevDocId.current) {
      const hasMessages =
        (useChatSessions.getState().getActive()?.messages.length ?? 0) > 0;
      if (hasMessages) {
        appendMessage({
          id: uid(),
          role: "system",
          content: `已切换文档 → ${activeDocName ?? "未命名"}（Agent 将操作此文档）`,
        });
      }
      prevDocId.current = activeDocId;
    }
  }, [activeDocId, activeDocName, appendMessage]);

  if (!open) return null;

  const host: AgentHostContext = {
    documentMarkdown: () => {
      const ed = getLiveEditor();
      return ed ? editorToMarkdown(ed) : "";
    },
    documentPath: () => useWorkspace.getState().getActive()?.path ?? null,
    workspacePath: () => useWorkspace.getState().workspacePath,
    applyDocumentEdit: (operation, content) => {
      const ed = getLiveEditor();
      const ws = useWorkspace.getState();
      const active = ws.getActive();
      // Snapshot BEFORE the AI touches the document; the toast offers 撤销.
      const guard = beforeAiEdit(
        `AI ${operation === "replace" ? "替换" : operation === "insert" ? "插入" : "追加"}前`,
      );
      if (ed) {
        if (operation === "replace") {
          ed.commands.setContent(content, true);
        } else if (operation === "insert") {
          ed.chain().focus().insertContent(content).run();
        } else {
          ed.chain().focus().insertContentAt(ed.state.doc.content.size, content).run();
        }
      } else if (active) {
        const next =
          operation === "replace"
            ? content
            : operation === "insert"
              ? `${content}\n\n${active.content}`
              : `${active.content}\n\n${content}`;
        ws.setContent(active.id, next);
      }
      showToast(
        t("toast.aiEdited"),
        guard ? { label: t("ai.undo"), run: guard.undo } : undefined,
      );
    },
    resolvePath: (p) => {
      const ws = useWorkspace.getState().workspacePath;
      if (!ws || p.startsWith("/")) return p;
      return `${ws.replace(/\/$/, "")}/${p}`;
    },
    replaceDiagram: (language, source) => {
      const ed = getLiveEditor();
      const guard = beforeAiEdit(`AI 修改 ${language} 图形前`);
      if (!ed) return false;
      const ctx = useUi.getState().diagramAiContext;
      let replaced = false;
      ed.state.doc.descendants((node, pos) => {
        if (replaced) return false;
        if (node.type.name !== "codeBlock") return true;
        const lang = (node.attrs.language as string) || "";
        const text = node.textContent;
        const langMatch =
          lang === language || lang.startsWith(language.split("-")[0]);
        const sourceMatch = ctx ? text.trim() === ctx.source.trim() : false;
        if (langMatch && (sourceMatch || !ctx)) {
          ed
            .chain()
            .focus()
            .command(({ tr }) => {
              tr.insertText(source.trim(), pos + 1, pos + node.nodeSize - 1);
              return true;
            })
            .run();
          replaced = true;
          return false;
        }
        return true;
      });
      if (replaced) {
        showToast(
          t("toast.aiEdited"),
          guard ? { label: t("ai.undo"), run: guard.undo } : undefined,
        );
      }
      return replaced;
    },
  };

  /** Abort the in-flight turn: stream, tools, queue. Partial text stays. */
  const stopAi = () => {
    stopRef.current = true;
    cancelAgentTurn();
    void (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("ai_cancel");
      } catch {
        /* browser dev */
      }
    })();
    // Unblock a pending permission dialog so the turn can settle.
    setPendingPerm((p) => {
      p?.resolve(false, false);
      return null;
    });
  };

  const send = async (queuedText?: string) => {
    const raw = (queuedText ?? input).trim();
    if (!raw && attachments.length === 0) return;
    // busy → park the question in the queue (market-agent behaviour)
    if (busy) {
      if (ai.chatQueue?.enabled !== false) {
        setQueue((q) => [...q, { id: uid(), text: raw }]);
        if (!queuedText) setInput("");
        return;
      }
      return;
    }

    // /command → expand into a structured prompt (built-ins + enabled skills)
    let text = raw;
    const cmdMatch = /^\/([\w一-龥-]+)\s*([\s\S]*)$/.exec(raw);
    if (cmdMatch) {
      const cmd = commandsWithSkills(ai.extensions?.skills ?? []).find(
        (c) => c.id === cmdMatch[1] || c.label === cmdMatch[1],
      );
      if (cmd) text = cmd.build(cmdMatch[2].trim());
    }

    // @mentions → pull referenced files into context
    const resolved = await resolveMentions(text);
    text = resolved.text;
    // selection present → the reply should rewrite that excerpt
    const selNow = sel;
    if (selNow) {
      text = `${text}\n\n【选区内容】\n${selNow.text}`;
    }
    // record the user's words first — never lose them to a config error
    const images: ChatImage[] = attachments
      .filter((a) => a.kind === "image")
      .map((a) => ({ dataUrl: a.dataUrl, mimeType: a.mimeType, name: a.name }));
    const extra = attachmentsToPromptText(attachments.filter((a) => a.kind !== "image"));
    const content = extra ? `${text}\n\n${extra}` : text;
    const userMsg: ChatMessage = {
      id: uid(),
      role: "user",
      content,
      images: images.length ? images : undefined,
      attachments: attachments.length ? [...attachments] : undefined,
    };
    appendMessage(userMsg);
    setInput("");
    setAttachments([]);
    if (!profile?.apiKey) {
      showToast(t("toast.aiNeedKey"));
      return;
    }
    setBusy(true);

    const asstId = uid();
    if (selNow) {
      setSelTargets((m) => ({ ...m, [asstId]: { from: selNow.from, to: selNow.to } }));
    }
    appendMessage({
      id: asstId,
      role: "assistant",
      content: "",
      streaming: true,
      modelId: profile.id,
      toolCalls: [],
    });

    // wire history (exclude empty streaming placeholder)
    const history: ChatMessage[] = (
      useChatSessions.getState().getActive()?.messages ?? []
    )
      .filter((m) => m.id !== asstId)
      .map((m) => {
        if (m.role !== "user" || !m.attachments?.length) return m;
        const imgs = m.attachments
          .filter((a) => a.kind === "image")
          .map((a) => ({ dataUrl: a.dataUrl, mimeType: a.mimeType, name: a.name }));
        return imgs.length ? { ...m, images: [...(m.images ?? []), ...imgs] } : m;
      });

    let acc = "";
    let thinkAcc = "";
    let textFlush = false;
    let thinkFlush = false;
    let finished = false;
    stopRef.current = false;
    const toolRecords: ToolCallRecord[] = [];

    const diagramHint = diagramCtx
      ? [
          "用户正在修改一个已存在的图形，请使用 edit_diagram 工具（mode=replace）输出修改后的图。",
          `当前图形语言：${diagramCtx.language}`,
          `当前图形源码：\n${diagramCtx.source}`,
        ].join("\n")
      : "";

    // MCP tools from enabled servers + enabled skills as prompt context
    let extraTools: { schema: ToolSchema }[] = [];
    let toolRoutes: Record<string, { serverId: string; toolName: string }> = {};
    if (ai.agentMode && ai.extensions?.mcpServers?.some((s) => s.enabled)) {
      const mcp = await loadMcpTools(ai.extensions.mcpServers);
      extraTools = mcp.tools.map((tool) => ({
        schema: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        } as ToolSchema,
      }));
      toolRoutes = mcp.routes;
    }
    const skillsHint = skillsToPrompt(ai.extensions?.skills ?? []);

    await runAgentTurn({
      profile,
      wire: chatToWire(history),
      extraTools,
      toolRoutes,
      systemPrompt: buildSystemPrompt(
        host,
        [skillsHint, diagramHint, resolved.context].filter(Boolean).join("\n\n"),
      ),
      permissions: ai.permissions,
      host,
      useTools: ai.agentMode,
      callbacks: {
        onText: (d: string) => {
          acc += d;
          // Flush at most every 50ms — per-token commits re-render the whole
          // message list and made fast models feel janky.
          if (!textFlush) {
            textFlush = true;
            window.setTimeout(() => {
              textFlush = false;
              if (finished) return;
              updateMessage(asstId, { content: acc, streaming: true });
            }, 50);
          }
        },
        onThinking: (d: string) => {
          thinkAcc += d;
          if (!thinkFlush) {
            thinkFlush = true;
            window.setTimeout(() => {
              thinkFlush = false;
              if (finished) return;
              updateMessage(asstId, { thinking: thinkAcc, streaming: true });
            }, 50);
          }
        },
        onToolUpdate: (record: ToolCallRecord) => {
          const idx = toolRecords.findIndex((t) => t.id === record.id);
          if (idx >= 0) toolRecords[idx] = record;
          else toolRecords.push(record);
          updateMessage(asstId, {
            content: acc,
            toolCalls: [...toolRecords],
          });
        },
        requestPermission: (kind, label, args) =>
          new Promise<{ allow: boolean; remember: boolean }>((resolve) => {
            setPendingPerm({
              kind,
              label,
              args,
              resolve: (allow, remember) => resolve({ allow, remember }),
            });
          }),
        onError: (e) => {
          finished = true;
          updateMessage(asstId, { error: e, streaming: false });
          setBusy(false);
        },
      },
    });

    finished = true;
    updateMessage(asstId, {
      content: acc,
      thinking: thinkAcc,
      streaming: false,
      toolCalls: [...toolRecords],
    });

    // Insert mode: write the answer into the document as well.
    // A cancelled turn keeps its partial text in chat but never writes it.
    if (!stopRef.current && ai.chatQueue?.mode === "insert" && acc.trim()) {
      const ed = getLiveEditor();
      const block = acc.trim();
      const target = selNow
        ? { from: selNow.from, to: selNow.to }
        : selTargets[asstId];
      const guard = beforeAiEdit();
      if (ed && useUi.getState().viewMode === "write") {
        if (target) {
          ed.chain().focus().deleteRange(target).insertContent(block).run();
        } else {
          ed.chain()
            .focus()
            .insertContentAt(ed.state.doc.content.size, `\n\n${block}\n\n`)
            .run();
        }
      } else {
        useWorkspace.getState().getActive() &&
          useWorkspace
            .getState()
            .setContent(
              useWorkspace.getState().getActive()!.id,
              `${useWorkspace.getState().getActive()!.content}\n\n${block}\n\n`,
            );
      }
      if (guard) {
        setAiUndo((m) => ({ ...m, [asstId]: guard.undo }));
        showToast(t("toast.aiInsert"), {
          label: t("ai.undo"),
          run: guard.undo,
        });
      }
    }

    setBusy(false);
    setPendingPerm(null);

    if (stopRef.current) {
      // Terminated — drop anything the user had queued behind it.
      setQueue([]);
      return;
    }

    // drain the queue sequentially
    setQueue((q) => {
      if (q.length === 0) return q;
      const [next, ...rest] = q;
      window.setTimeout(() => void send(next.text), 60);
      return rest;
    });
  };

  const addFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    void filesToAttachments(files).then((list) => {
      setAttachments((prev) => [...prev, ...list]);
    });
  };

  /** Put the assistant answer back over the captured selection. */
  const replaceSel = (asstId: string) => {
    const msg = messages.find((m) => m.id === asstId);
    const target = selTargets[asstId];
    if (!msg?.content.trim() || !target) return;
    const ed = getLiveEditor();
    if (!ed) return;
    selIgnored.current = true;
    const guard = beforeAiEdit("AI 替换前");
    ed
      .chain()
      .focus()
      .deleteRange({ from: target.from, to: target.to })
      .insertContent(msg.content.trim())
      .run();
    setSel(null);
    setSelTargets((m) => {
      const next = { ...m };
      delete next[asstId];
      return next;
    });
    if (guard) setAiUndo((m) => ({ ...m, [asstId]: guard.undo }));
    showToast(t("toast.aiReplace"), {
      label: t("ai.undo"),
      run: () => guard?.undo(),
    });
    window.setTimeout(() => {
      selIgnored.current = false;
    }, 300);
  };

  /** Parked prompt → straight into the document, no waiting for the AI. */
  const insertQueued = (text: string, id: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const guard = beforeAiEdit("AI 插入前");
    const ed = getLiveEditor();
    if (ed && useUi.getState().viewMode === "write") {
      ed
        .chain()
        .focus()
        .insertContentAt(ed.state.doc.content.size, `\n\n${trimmed}\n\n`)
        .run();
    } else {
      const active = useWorkspace.getState().getActive();
      if (active) {
        useWorkspace
          .getState()
          .setContent(active.id, `${active.content}\n\n${trimmed}\n\n`);
      }
    }
    setQueue((list) => list.filter((x) => x.id !== id));
    if (guard) {
      showToast(t("toast.aiInsert"), {
        label: t("ai.undo"),
        run: () => guard.undo(),
      });
    } else {
      showToast(t("toast.aiInsert"));
    }
  };

  const insertAnswer = (asstId: string) => {
    const msg = messages.find((m) => m.id === asstId);
    if (!msg?.content.trim()) return;
    const ed = getLiveEditor();
    if (!ed) return;
    const guard = beforeAiEdit("AI 插入前");
    ed
      .chain()
      .focus()
      .insertContentAt(ed.state.doc.content.size, `\n\n${msg.content.trim()}\n\n`)
      .run();
    if (guard) setAiUndo((m) => ({ ...m, [asstId]: guard.undo }));
    showToast(t("toast.aiInsert"), {
      label: t("ai.undo"),
      run: () => guard?.undo(),
    });
  };

  /** Revert the document to just before this message's AI edit. */
  const undoAiEdit = (asstId: string) => {
    const run = aiUndo[asstId];
    if (!run) return;
    run();
    setAiUndo((m) => {
      const next = { ...m };
      delete next[asstId];
      return next;
    });
    showToast(t("toast.aiUndone"));
  };

  return (
    <aside
      className={`ai-sidebar${dragOver ? " is-dragover" : ""}${panelResize.resizing ? " is-resizing" : ""}`}
      style={{ width: panelResize.displayWidth }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dt = e.dataTransfer;
        if (dt?.files?.length) addFiles(dt.files);
      }}
    >
      <div
        className={`panel-resize-handle${panelResize.resizing ? " is-active" : ""}`}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("ai.resizeHint")}
        title={t("ai.resizeHint")}
        onPointerDown={panelResize.onPointerDown}
        onPointerMove={panelResize.onPointerMove}
        onPointerUp={panelResize.onPointerUp}
        onDoubleClick={panelResize.onDoubleClick}
      />
      <div className="panel-header">
        <span className="panel-title">{t("ai.title")}</span>
        <div className="panel-actions">
<button
            type="button"
            className="icon-btn"
            title={t("sessions.new")}
            aria-label={t("sessions.new")}
            onClick={() => {
              createSession();
              setShowSessions(false);
            }}
          >
            <Icon name="plus" size={15} />
          </button>
          <button
            type="button"
            className={`icon-btn${showSessions ? " is-on" : ""}`}
            title={t("sessions.title")}
            aria-label={t("sessions.title")}
            onClick={() => setShowSessions((v) => !v)}
          >
            <Icon name="more" size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t("sessions.clearCurrent")}
            aria-label={t("sessions.clearCurrent")}
            onClick={clearCurrent}
          >
            <Icon name="trash" size={15} />
          </button>
        </div>
      </div>


      {showSessions ? (
        <SessionDrawer onClose={() => setShowSessions(false)} />
      ) : (
        <>
          <div className="ai-doc-chip" title={t("ai.currentDoc")}>
            <Icon name="fileNew" size={11} />
            <span className="ai-doc-chip-label">{t("ai.currentDoc")}：</span>
            <span className="ai-doc-chip-name">{activeDocName ?? t("ai.noDoc")}</span>
          </div>
          {activeSession && activeSession.title !== "新会话" && (
            <div className="ai-session-chip" title={activeSession.title}>
              <Icon name="edit" size={11} />
              <span>{activeSession.title}</span>
            </div>
          )}
          <div className="ai-messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="ai-empty">
            <div className="ai-empty-hero">
              <span className="ai-empty-logo">
                <Icon name="ai" size={22} />
              </span>
              <p className="ai-empty-title">{t("ai.emptyTitle")}</p>
              <p className="ai-empty-sub">{t("ai.emptySub")}</p>
            </div>
            <div className="ai-suggests">
              {(
                [
                  [t("ai.suggest.summary"), "outline", "summary"],
                  [t("ai.suggest.diagram"), "chart", "diagram"],
                  [t("ai.suggest.rewrite"), "edit", "polish"],
                  [t("ai.suggest.abstract"), "fileNew", "abstract"],
                ] as const
              ).map(([label, icon, cmd]) => (
                <button
                  key={cmd}
                  type="button"
                  className="ai-suggest-card"
                  title={t("ai.suggestHint")}
                  onClick={() => void send(`/${cmd}`)}
                >
                  <span className="ai-suggest-icon">
                    <Icon name={icon} size={14} />
                  </span>
                  <span className="ai-suggest-text">{label}</span>
                  <span className="ai-suggest-tag">/{cmd}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) =>
          m.role === "system" ? (
            <div key={m.id} className="ai-sys-note">
              {m.content}
            </div>
          ) : (
          <div key={m.id} className={`ai-msg ai-msg-${m.role}`}>
            <div className="ai-msg-avatar" aria-hidden>
              {m.role === "user" ? (
                <Icon name="edit" size={12} />
              ) : (
                <Icon name="ai" size={12} />
              )}
            </div>
            <div className="ai-msg-main">
              <div className="ai-msg-role">
                {m.role === "user" ? t("ai.roleYou") : profile?.name ?? "AI"}
              </div>
              <div className="ai-msg-body">
              {m.images?.map((img) => (
                <img
                  key={img.dataUrl.slice(0, 32)}
                  className="ai-thumb"
                  src={img.dataUrl}
                  alt={img.name}
                />
              ))}
              {m.thinking && (
                <div className="ai-think">
                  <Foldable
                    collapsedHeight={72}
                    expandLabel={t("ai.expand")}
                    collapseLabel={t("ai.collapse")}
                    disabled={m.streaming && !m.content}
                  >
                    <div className="ai-think-head">
                      <Icon name="ai" size={11} /> {t("ai.thinking")}
                    </div>
                    <pre className="ai-think-text">{m.thinking}</pre>
                  </Foldable>
                </div>
              )}
              {m.streaming && !m.content && !m.thinking && (
                <div className="ai-waiting" aria-busy="true">
                  <span className="ai-waiting-dots" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  {t("ai.waiting")}
                </div>
              )}
              {m.content && (
                <div
                  className="ai-msg-text ai-msg-md"
                  dangerouslySetInnerHTML={{ __html: renderAiMarkdown(m.content) }}
                />
              )}
              {m.toolCalls?.map((tc) => (
                <ToolCallCard key={tc.id} tc={tc} />
              ))}
              {m.error && <span className="ai-error">{m.error}</span>}
              </div>
              {m.role === "assistant" && !m.streaming && m.content.trim() && (
                <div className="ai-msg-actions">
                  {aiUndo[m.id] ? (
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => undoAiEdit(m.id)}
                    >
                      {t("ai.undo")}
                    </button>
                  ) : (
                    <>
                      {selTargets[m.id] && (
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => replaceSel(m.id)}
                        >
                          {t("ai.replaceSelection")}
                        </button>
                      )}
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => insertAnswer(m.id)}
                      >
                        {t("ai.insertToDoc")}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
          ),
        )}
          </div>
        </>
      )}

      {pendingPerm && (
        <div className="perm-prompt">
          <div className="perm-title">{t("ai.permTitle")}</div>
          <div className="perm-label">{pendingPerm.label}</div>
          <div className="perm-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                pendingPerm.resolve(true, false);
                setPendingPerm(null);
              }}
            >
              {t("ai.permOnce")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                pendingPerm.resolve(true, true);
                setPendingPerm(null);
              }}
            >
              {t("ai.permAlways")}
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                pendingPerm.resolve(false, false);
                setPendingPerm(null);
              }}
            >
              {t("ai.permDeny")}
            </button>
          </div>
        </div>
      )}

      {diagramCtx && (
        <div className="ai-diagram-ctx" ref={diagramRef}>
          <div className="ai-diagram-ctx-head">
            <span className="ai-diagram-badge">
              <Icon name="chart" size={12} />
              {diagramCtx.language}
            </span>
            <span className="ai-diagram-label">{t("ai.diagramCtx2")}</span>
            <button
              type="button"
              className="icon-btn"
              title={t("common.close")}
              aria-label={t("common.close")}
              onClick={() => setDiagramCtx(null)}
            >
              <Icon name="close" size={13} />
            </button>
          </div>
          <pre className="ai-diagram-ctx-src">{diagramCtx.source.slice(0, 260)}</pre>
          <div className="ai-diagram-actions">
            {[
              [t("ai.diagramBeautify"), "美化配色"],
              [t("ai.diagramAddNodes"), "加节点"],
              [t("ai.diagramToSequence"), "换时序图"],
            ].map(([label, tag]) => (
              <button
                key={label}
                type="button"
                className="ai-diagram-chip"
                title={tag}
                onClick={() => setInput(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {sel && (
        <div className="ai-sel-chip" title={t("ai.selChipHint")}>
          <Icon name="edit" size={11} />
          <span className="ai-sel-label">{t("ai.selChip")} · {sel.text.length} 字</span>
          <span className="ai-sel-preview">
            {sel.text.length > 36 ? `${sel.text.slice(0, 36)}…` : sel.text}
          </span>
          <button
            type="button"
            className="ai-sel-clear"
            title={t("ai.selClear")}
            aria-label={t("ai.selClear")}
            onClick={() => {
              selIgnored.current = true;
              setSel(null);
              window.setTimeout(() => {
                selIgnored.current = false;
              }, 300);
            }}
          >
            ×
          </button>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="ai-attachments">
          {attachments.map((att, i) => (
            <span key={att.id} className="ai-attach-chip" title={`${att.name} · ${formatSize(att.size)}`}>
              <Icon name={att.kind === "image" ? "image" : att.kind === "text" ? "fileNew" : "export"} size={11} />
              {att.name.length > 18 ? `${att.name.slice(0, 18)}…` : att.name}
              <button
                type="button"
                aria-label="移除附件"
                onClick={() =>
                  setAttachments((prev) => prev.filter((_, j) => j !== i))
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {(cmdOpen || mentionOpen) && (
        <div className="ai-ac">
          {cmdOpen &&
            filterCommands(cmdQuery, commandsWithSkills(ai.extensions?.skills ?? []))
              .slice(0, 8)
              .map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ai-ac-item${i === acIndex ? " is-active" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setInput((prev) => replaceSlashToken(prev, c.id));
                    setCmdOpen(false);
                  }}
                >
                  <span className="ai-ac-title">{c.label}</span>
                  <span className="ai-ac-hint">{c.hint}</span>
                </button>
              ))}
          {mentionOpen &&
            mentionItems
              .filter((m) => m.label.toLowerCase().includes(mentionQuery.toLowerCase()))
              .slice(0, 8)
              .map((m, i) => (
                <button
                  key={m.token + i}
                  type="button"
                  className={`ai-ac-item${i === acIndex ? " is-active" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setInput((prev) => prev.replace(/@[^@\s]*$/, `${m.token} `));
                    setMentionOpen(false);
                  }}
                >
                  <span className="ai-ac-title">
                    <Icon name="fileNew" size={12} /> {m.label}
                  </span>
                  <span className="ai-ac-hint">
                    {m.kind === "current" ? "当前文档" : m.kind === "open" ? "已打开" : "工作区"}
                  </span>
                </button>
              ))}
        </div>
      )}

      {queue.length > 0 && (
        <div className="ai-queue">
          <div className="ai-queue-head">
            <span>
              <Icon name="more" size={12} /> {t("ai.queueTitle", { count: queue.length })}
            </span>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setQueue([])}
            >
              {t("ai.queueClear")}
            </button>
          </div>
          {queue.map((q, i) => (
            <div key={q.id} className="ai-queue-item">
              <span className="ai-queue-idx">{i + 1}</span>
              <span className="ai-queue-text">{q.text}</span>
              <button
                type="button"
                className="ghost-btn ai-queue-insert"
                title={t("ai.insertToDoc")}
                onClick={() => insertQueued(q.text, q.id)}
              >
                {t("ai.queueInsert")}
              </button>
              <button
                type="button"
                className="icon-btn"
                title={t("ai.queueRemove")}
                aria-label={t("ai.queueRemove")}
                onClick={() => setQueue((list) => list.filter((x) => x.id !== q.id))}
              >
                <Icon name="close" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="ai-input-row">
        <div className="ai-composer">
        <div className="ai-input-wrap">
        <HighlightedInput text={input} />
        <textarea
          className="ai-input"
          rows={3}
          onScroll={(e) => {
            const hl = e.currentTarget.previousElementSibling as HTMLElement | null;
            if (hl) hl.scrollTop = e.currentTarget.scrollTop;
          }}
          placeholder={
            ai.agentMode
              ? t("ai.placeholderAgent")
              : t("ai.placeholderChat")
          }
          value={input}
          onPaste={(e) => {
            const items = e.clipboardData?.items ?? [];
            const files: File[] = [];
            for (const it of Array.from(items)) {
              if (it.kind === "file") {
                const f = it.getAsFile();
                if (f) files.push(f);
              }
            }
            if (files.length) {
              e.preventDefault();
              addFiles(files);
            }
          }}
          onKeyDown={(e) => {
            const list = cmdOpen
              ? filterCommands(cmdQuery, commandsWithSkills(ai.extensions?.skills ?? []))
              : mentionOpen
                ? mentionItems.filter((m) =>
                    m.label.toLowerCase().includes(mentionQuery.toLowerCase()),
                  )
                : [];
            if ((cmdOpen || mentionOpen) && list.length) {
              const move = (delta: number) => {
                const next = (acIndexRef.current + delta + list.length) % list.length;
                acIndexRef.current = next;
                setAcIndex(next);
                // keep the highlighted row in view when the list is long
                window.requestAnimationFrame(() => {
                  document
                    .querySelector(".ai-ac-item.is-active")
                    ?.scrollIntoView({ block: "nearest" });
                });
              };
              if (e.key === "ArrowDown") {
                e.preventDefault();
                move(1);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                move(-1);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                if (cmdOpen) {
                  const cmd = list[acIndex] as AiCommand;
                  setInput((prev) => replaceSlashToken(prev, cmd.id));
                  setCmdOpen(false);
                } else {
                  const m = list[acIndex] as MentionItem;
                  // replace the trailing @query with the token
                  setInput((prev) =>
                    prev.replace(/@[^@\s]*$/, `${m.token} `),
                  );
                  setMentionOpen(false);
                }
                setAcIndex(0);
                return;
              }
              if (e.key === "Escape") {
                setCmdOpen(false);
                setMentionOpen(false);
                return;
              }
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          onChange={(e) => {
            const v = e.target.value;
            setInput(v);
            const slashQuery = matchSlashToken(v);
            const at = /@([^@\s]*)$/.exec(v);
            if (slashQuery !== null) {
              setCmdOpen(true);
              setMentionOpen(false);
              setCmdQuery(slashQuery);
              setAcIndex(0);
            } else if (at) {
              setMentionOpen(true);
              setCmdOpen(false);
              setMentionQuery(at[1]);
              setAcIndex(0);
              void collectMentionItems().then(setMentionItems);
            } else {
              setCmdOpen(false);
              setMentionOpen(false);
            }
          }}
        />
        </div>
        <div className="ai-composer-bar">
          <div className="ai-model-wrap" ref={modelRef}>
            <button
              type="button"
              className={`ai-model-chip${showModel ? " is-open" : ""}`}
              title={`${profile?.name ?? ""} — ${profile ? activeModelOf(profile) || t("ai.switchModel") : t("ai.switchModel")}`}
              aria-label={t("ai.switchModel")}
              aria-haspopup="listbox"
              aria-expanded={showModel}
              onClick={() => setShowModel((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setShowModel(false);
              }}
            >
              <Icon name="ai" size={13} />
              <span className="ai-model-chip-name">
                {profile
                  ? modelLabelOf(
                      profile.models.find((m) => m.id === profile.activeModelId),
                    ) || profile.name
                  : t("ai.noModel")}
              </span>
              <Icon name="chevronDown" size={12} />
            </button>
            {showModel && (
              <div className="ai-model-menu" role="listbox">
                {ai.profiles.length === 0 && (
                  <button
                    type="button"
                    className="ai-model-item"
                    onClick={() => {
                      setShowModel(false);
                      useUi.getState().setSettingsOpen(true);
                    }}
                  >
                    <span className="ai-model-item-name">{t("ai.noModel")}</span>
                    <span className="ai-model-item-meta">{t("ai.noModelHint")}</span>
                  </button>
                )}
                {ai.profiles.map((p) => (
                  <div key={p.id} className="ai-model-group">
                    <div className="ai-model-group-head">
                      <span>{p.name}</span>
                      <span className="ai-model-group-meta">
                        {p.protocol === "anthropic" ? "Anthropic" : "OpenAI"}
                      </span>
                    </div>
                    {p.models.map((m) => {
                      const isActive =
                        p.id === ai.activeProfileId && m.id === p.activeModelId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`ai-model-item${isActive ? " is-active" : ""}`}
                          onClick={() => {
                            setAi({
                              activeProfileId: p.id,
                              profiles: ai.profiles.map((x) =>
                                x.id === p.id
                                  ? { ...x, activeModelId: m.id }
                                  : x,
                              ),
                            });
                            setShowModel(false);
                          }}
                        >
                          <span className="ai-model-item-name">
                            {modelLabelOf(m)}
                          </span>
                          {m.label ? (
                            <span className="ai-model-item-meta">{m.model}</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="ai-composer-tools">
            <span className="perm-quick" ref={permRef}>
              <button
                type="button"
                className={`icon-btn${showPerms ? " is-on" : ""}`}
                title={t("ai.quickPerms")}
                aria-label={t("ai.quickPerms")}
                onClick={() => setShowPerms((v) => !v)}
              >
                <Icon name="shield" size={15} />
              </button>
              {showPerms && (
                <div className="perm-popover">
                  <div className="perm-popover-title">{t("ai.quickPerms")}</div>
                  {(
                    [
                      ["editDocument", t("perm.editDocument")],
                      ["readFiles", t("perm.readFiles")],
                      ["writeFiles", t("perm.writeFiles")],
                      ["runCommand", t("perm.runCommand")],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="perm-quick-row">
                      <span>{label}</span>
                      <select
                        value={perms[key]}
                        onChange={(e) => patchPerms({ [key]: e.target.value } as never)}
                      >
                        <option value="allow">{t("perm.allow")}</option>
                        <option value="ask">{t("perm.ask")}</option>
                        <option value="deny">{t("perm.deny")}</option>
                      </select>
                    </label>
                  ))}
                </div>
              )}
            </span>
            <button
              type="button"
              className={`icon-btn${ai.agentMode ? " is-on" : ""}`}
              title={ai.agentMode ? t("ai.agentModeOn") : t("ai.agentModeOff")}
              aria-label={t("ai.toggleAgent")}
              onClick={() => setAi({ agentMode: !ai.agentMode })}
            >
              <Icon name="target" size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={t("ai.attachFiles")}
              aria-label={t("ai.attachFiles")}
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="image" size={15} />
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(e) => addFiles(e.target.files)}
            />
            {ai.chatQueue?.mode === "insert" && (
              <button
                type="button"
                className="ai-mode-badge"
                title={t("ai.insertModeHint")}
                aria-label={t("ai.insertMode")}
                onClick={() => {
                  setAi({
                    chatQueue: { ...ai.chatQueue, mode: "chat" },
                  });
                  showToast(t("toast.aiModeChat"));
                }}
              >
                <Icon name="fileNew" size={11} /> {t("ai.insertMode")}
              </button>
            )}
            {ai.chatQueue?.mode !== "insert" && (
              <button
                type="button"
                className="ai-mode-badge is-chat"
                title={t("ai.chatModeHint")}
                aria-label={t("ai.chatMode")}
                onClick={() => {
                  setAi({
                    chatQueue: { ...ai.chatQueue, mode: "insert" },
                  });
                  showToast(t("toast.aiModeInsert"));
                }}
              >
                <Icon name="edit" size={11} /> {t("ai.chatMode")}
              </button>
            )}
          </div>
          <button
            type="button"
            className={`ai-send-btn${busy ? " is-stop" : ""}`}
            title={busy ? t("ai.stop") : t("ai.send")}
            disabled={!busy && (!input.trim() && !attachments.length)}
            onClick={() => (busy ? stopAi() : void send())}
          >
            {busy ? <Icon name="stop" size={14} /> : t("ai.send")}
          </button>
        </div>
        </div>
      </div>
    </aside>
  );
}
