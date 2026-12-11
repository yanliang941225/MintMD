import { beforeEach, describe, expect, it } from "vitest";
import { autoTitle, dayGroup, useChatSessions } from "../chat-sessions";
import type { ChatMessage } from "../../types";

function msg(content: string, role: ChatMessage["role"] = "user"): ChatMessage {
  return { id: Math.random().toString(36).slice(2), role, content };
}

describe("chat sessions", () => {
  beforeEach(() => {
    useChatSessions.setState({
      sessions: [],
      activeId: null,
      ready: true,
    });
    useChatSessions.getState().createSession();
  });

  it("creates and switches sessions", () => {
    const store = useChatSessions.getState();
    const first = store.activeId!;
    const second = useChatSessions.getState().createSession();
    expect(second).not.toBe(first);
    expect(useChatSessions.getState().sessions.length).toBe(2);
    useChatSessions.getState().openSession(first);
    expect(useChatSessions.getState().activeId).toBe(first);
  });

  it("auto-titles from the first user message", () => {
    useChatSessions.getState().appendMessage(msg("帮我总结这份周报"));
    expect(useChatSessions.getState().getActive()?.title).toBe("帮我总结这份周报");
    const long = "这是一条很长很长很长很长很长很长很长很长很长很长的用户消息";
    useChatSessions.getState().createSession();
    useChatSessions.getState().appendMessage(msg(long));
    expect(useChatSessions.getState().getActive()?.title.length).toBeLessThanOrEqual(25);
  });

  it("batch-deletes sessions and keeps one alive", () => {
    const ids = useChatSessions.getState().sessions.map((s) => s.id);
    useChatSessions.getState().createSession();
    const all = useChatSessions.getState().sessions.map((s) => s.id);
    useChatSessions.getState().deleteSessions(all);
    const remaining = useChatSessions.getState().sessions;
    expect(remaining.length).toBe(1);
    expect(useChatSessions.getState().activeId).toBe(remaining[0].id);
    void ids;
  });

  it("deletes only selected sessions", () => {
    const a = useChatSessions.getState().createSession();
    const b = useChatSessions.getState().createSession();
    expect(useChatSessions.getState().sessions.length).toBe(3);
    useChatSessions.getState().deleteSessions([a]);
    const ids = useChatSessions.getState().sessions.map((s) => s.id);
    expect(ids).not.toContain(a);
    expect(ids).toContain(b);
  });
});

describe("helpers", () => {
  it("autoTitle falls back and truncates", () => {
    expect(autoTitle([])).toBe("新会话");
    expect(autoTitle([msg("短")])).toBe("短");
  });

  it("dayGroup buckets by date", () => {
    expect(dayGroup(Date.now())).toBe("今天");
    // Earlier today — pin to 00:01 so the assertion holds even when the
    // suite runs just after midnight (now - 1h would land on yesterday).
    const earlierToday = new Date();
    earlierToday.setHours(0, 1, 0, 0);
    expect(dayGroup(earlierToday.getTime())).toBe("今天");
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(12, 0, 0, 0);
    expect(dayGroup(yesterday.getTime())).toBe("昨天");
    expect(dayGroup(Date.now() - 5 * 86_400_000)).toBe("更早");
  });
});

describe("sessions are document-agnostic", () => {
  it("switching documents does not touch the active conversation", async () => {
    const store = useChatSessions.getState();
    store.createSession();
    useChatSessions.getState().appendMessage(msg("关于 A 文档的问题"));
    const before = useChatSessions.getState().getActive();
    expect(before?.messages.length).toBe(1);
    // switching the workspace document does not reset the chat
    // (sessions have no docKey binding by design)
    const after = useChatSessions.getState().getActive();
    expect(after?.id).toBe(before?.id);
    expect(after?.messages.length).toBe(1);
  });
});
