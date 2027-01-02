import type { ChatMessage, ConversationSession, GroupChatMessage } from '@/types';
import { createId } from '@/lib/utils';
import type { AgentActions, GetAgentState, SetAgentState } from './types';

export function conversationActions(set: SetAgentState, get: GetAgentState) {
  return {
    setSessionAgyConversationId: (sessionId, convId) =>
      set((state) => ({
        sessions: state.sessions.map((s) =>
          s.id === sessionId ? { ...s, agyConversationId: convId } : s
        ),
      })),

    createSession: (firstTitle = '新会话') => {
      const now = new Date().toISOString();
      const session: ConversationSession = {
        id: createId('chat'),
        title: firstTitle.slice(0, 30) || '新会话',
        messages: [],
        workspacePath: get().activeWorkspace || undefined,
        createdAt: now,
        updatedAt: now,
      };
      set((state) => ({
        sessions: [session, ...state.sessions].slice(0, 80),
        activeSessionId: session.id,
        activeNav: 'chat',
      }));
      return session;
    },

    selectSession: (id) => set({ activeSessionId: id, activeNav: 'chat' }),

    togglePinSession: (id) =>
      set((state) => ({
        sessions: state.sessions.map((s) =>
          s.id === id ? { ...s, pinned: !s.pinned } : s
        ),
      })),

    deleteSession: (id) =>
      set((state) => {
        const nextSessions = state.sessions.filter((s) => s.id !== id);
        const nextActive =
          state.activeSessionId === id ? nextSessions[0]?.id ?? null : state.activeSessionId;
        return { sessions: nextSessions, activeSessionId: nextActive };
      }),

    clearAllSessions: () => set({ sessions: [], activeSessionId: null }),

    appendGroupMessage: (msg) => {
      const created: GroupChatMessage = {
        ...msg,
        id: createId('gmsg'),
        createdAt: new Date().toISOString(),
      };
      set((state) => ({
        groupMessages: [...state.groupMessages, created].slice(-120),
      }));
      return created;
    },

    updateGroupMessage: (id, updater) =>
      set((state) => ({
        groupMessages: state.groupMessages.map((m) => (m.id === id ? updater(m) : m)),
      })),

    toggleGroupAgent: (agentId) =>
      set((state) => {
        const exists = state.groupActiveAgents.includes(agentId);
        if (exists && state.groupActiveAgents.length <= 1) return state;
        const next = exists
          ? state.groupActiveAgents.filter((a) => a !== agentId)
          : [...state.groupActiveAgents, agentId];
        return { groupActiveAgents: next };
      }),

    clearGroupMessages: () => set({ groupMessages: [] }),

    appendMessage: (sessionId, msg) => {
      const created: ChatMessage = {
        ...msg,
        id: createId('msg'),
        createdAt: new Date().toISOString(),
      };
      set((state) => ({
        sessions: state.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          const autoTitle =
            s.messages.length === 0 && msg.role === 'user'
              ? msg.content.trim().slice(0, 26) || '新会话'
              : s.title;
          return {
            ...s,
            title: autoTitle,
            messages: [...s.messages, created],
            updatedAt: created.createdAt,
          };
        }),
      }));
      return created;
    },

    updateMessage: (sessionId, messageId, updater) =>
      set((state) => ({
        sessions: state.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            messages: s.messages.map((m) => (m.id === messageId ? updater(m) : m)),
            updatedAt: new Date().toISOString(),
          };
        }),
      })),
  } satisfies Partial<AgentActions>;
}
