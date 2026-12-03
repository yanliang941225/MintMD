import { useEffect, useRef, useState } from "react";
import { useAiChat, useUi } from "../stores/ui";
import { useSettings } from "../stores/settings";
import { buildSystemPrompt, streamChat } from "../ai/client";
import { getLiveEditor } from "../editor/bridge";
import { editorToMarkdown } from "../editor/MintEditor";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function AiSidebar() {
  const open = useUi((s) => s.aiOpen);
  const setToast = useUi((s) => s.showToast);
  const { messages, streaming, addMessage, updateMessage, setStreaming, clear } =
    useAiChat();
  const aiConfig = useSettings((s) => s.ai);
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  if (!open) return null;

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || streaming) return;
    if (!aiConfig.apiKey) {
      setToast("请先在设置中配置 API Key");
      return;
    }
    setInput("");
    const userId = uid();
    addMessage({ id: userId, role: "user", content: text });
    const asstId = uid();
    addMessage({
      id: asstId,
      role: "assistant",
      content: "",
      streaming: true,
    });
    setStreaming(true);

    const ed = getLiveEditor();
    const doc = ed ? editorToMarkdown(ed) : "";
    const turns = [
      { role: "system" as const, content: buildSystemPrompt(doc) },
      ...useAiChat
        .getState()
        .messages.filter((m) => m.content.trim() && !m.error)
        .map((m) => ({
          role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: m.content,
        })),
    ];

    await streamChat(aiConfig, turns, {
      onDelta: (d) => {
        const cur = useAiChat
          .getState()
          .messages.find((m) => m.id === asstId);
        updateMessage(asstId, {
          content: (cur?.content ?? "") + d,
          streaming: true,
        });
      },
      onDone: (full) => {
        updateMessage(asstId, { content: full, streaming: false });
        setStreaming(false);
      },
      onError: (err) => {
        updateMessage(asstId, {
          content: "",
          streaming: false,
          error: err,
        });
        setStreaming(false);
      },
    });
  };

  const insertAtCursor = (text: string) => {
    const ed = getLiveEditor();
    if (!ed) return;
    ed.chain().focus().insertContent(text).run();
    setToast("已插入到文档");
  };

  return (
    <aside className="ai-sidebar">
      <div className="panel-header">
        <span className="panel-title">AI 助手</span>
        <div className="panel-actions">
          <button type="button" className="icon-btn" title="清空对话" onClick={clear}>
            🗑
          </button>
        </div>
      </div>
      <div className="ai-messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="ai-empty">
            <p>和 AI 一起写文档</p>
            <div className="ai-suggests">
              {["总结当前文档", "写一个周报大纲", "润色这段文字"].map((s) => (
                <button
                  key={s}
                  type="button"
                  className="ghost-btn"
                  onClick={() => void send(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`ai-msg ai-msg-${m.role}`}>
            <div className="ai-msg-role">
              {m.role === "user" ? "你" : "MintMD AI"}
            </div>
            <div className="ai-msg-body">
              {m.error ? (
                <span className="ai-error">{m.error}</span>
              ) : (
                <>
                  <pre className="ai-msg-text">{m.content}</pre>
                  {m.role === "assistant" && m.content && !m.streaming && (
                    <div className="ai-msg-actions">
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => insertAtCursor(`\n\n${m.content}\n\n`)}
                      >
                        插入到文档
                      </button>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => {
                          const ed = getLiveEditor();
                          if (!ed) return;
                          const { from, to } = ed.state.selection;
                          if (from === to) {
                            setToast("请先选中要替换的文本");
                            return;
                          }
                          ed.chain().focus().deleteRange({ from, to }).insertContent(m.content).run();
                          setToast("已替换选区");
                        }}
                      >
                        替换选区
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="ai-input-row">
        <textarea
          className="ai-input"
          rows={3}
          placeholder="向 AI 提问…（Enter 发送，Shift+Enter 换行）"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="button"
          className="primary-btn"
          disabled={streaming || !input.trim()}
          onClick={() => void send()}
        >
          发送
        </button>
      </div>
    </aside>
  );
}
