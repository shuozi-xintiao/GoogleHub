'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  HUB_SCHEMA_VERSION,
  type ActiveNav,
  type AgentEngine,
  type AgentFocusMode,
  type AppTheme,
  type AutomatedTask,
  type ChatMessage,
  type ConversationSession,
  type DesktopSettings,
  type GeminiApiSettings,
  type GooglePerkId,
  type GroupAgentId,
  type GroupChatMessage,
  type HubPersistedState,
  type IntegrationSettings,
  type McpServerConfig,
  type PerkUsageRecord,
  type PermissionMode,
  type ThinkingLevel,
} from '@/types';
import type { AgyModelOption, AgyUsageItem, DetectedEngines } from '@/types/electron';
import { GOOGLE_PERKS } from '@/data/google-perks';
import { createId } from '@/lib/utils';

function createInitialPerkUsage(): Record<GooglePerkId, PerkUsageRecord> {
  const map = {} as Record<GooglePerkId, PerkUsageRecord>;
  for (const perk of GOOGLE_PERKS) {
    map[perk.id] = { perkId: perk.id, count: 0 };
  }
  return map;
}

function createDefaultAutomations(): AutomatedTask[] {
  return [
    {
      id: 'auto-repo-check',
      title: '每日代码工作区巡检',
      description: '自动检查当前工作区目录结构与 Git 状态，给出风险提醒与今日优先项。',
      prompt: '/Antigravity 检查当前工作区的目录结构和 git status，总结最近变动并给出 3 条可立即执行的改进建议。',
      schedule: 'daily',
      enabled: true,
    },
    {
      id: 'auto-perk-review',
      title: '闲置 Google 权益巡检简报',
      description: '梳理尚未充分使用的会员权益（Colab、Flow、NotebookLM 等），给出 5 分钟激活计划。',
      prompt: '请帮我规划一个 5 分钟能激活 Google Colab、Nano Banana 和 NotebookLM 的轻量体验清单。',
      schedule: 'weekly',
      enabled: true,
    },
    {
      id: 'auto-yt-digest',
      title: 'YouTube 技术视频学习笔记',
      description: '配合会员无广告观看，把技术视频转化为结构化架构笔记与 NotebookLM 播客材料。',
      prompt: '/NotebookLM 请帮我准备一份通用的「YouTube 开源项目视频拆解模板」，方便我贴链接后直接生成代码思路与播客大纲。',
      schedule: 'manual',
      enabled: true,
    },
  ];
}

const defaultIntegrations: IntegrationSettings = {
  gemini: {
    apiKey: '',
    defaultModel: 'gemini-2.5-pro',
    baseUrl: '',
    enabled: true,
  },
  mcpServers: [
    {
      id: 'mcp-local-default',
      name: 'local-mcp-server（示例）',
      endpoint: 'http://localhost:3100/mcp',
      transport: 'streamable-http',
      authHeader: '',
      enabled: false,
      lastStatus: 'unknown',
      discoveredTools: [],
    },
  ],
  desktop: {
    minimizeToTray: true,
    globalShortcut: 'Alt+Shift+G',
    cliWorkingDir: '',
  },
  autoOpenCompanion: true,
};

function buildInitialPersisted(): HubPersistedState {
  return {
    schemaVersion: HUB_SCHEMA_VERSION,
    theme: 'dark',
    engine: 'antigravity',
    agyModel: 'gemini-4-neon-high',
    apiThinkingLevel: 'high',
    autoSelectPerks: true,
    permissionMode: 'standard',
    agentMode: 'all',
    workspaces: [],
    activeWorkspace: '',
    sessions: [],
    activeSessionId: null,
    groupMessages: [],
    groupActiveAgents: ['architect', 'engineer', 'designer', 'critic'],
    automations: createDefaultAutomations(),
    perkUsage: createInitialPerkUsage(),
    integrations: {
      ...defaultIntegrations,
      desktop: { ...defaultIntegrations.desktop, cliWorkingDir: '' },
    },
  };
}

interface AgentUiState {
  hasHydrated: boolean;
  activeNav: ActiveNav;
  companionOpen: boolean;
  companionUrl: string;
  companionTitle: string;
  settingsModalOpen: boolean;
  settingsInitialTab: 'gemini' | 'mcp' | 'desktop';
  commandPaletteOpen: boolean;
  composerFocusNonce: number;
  sidebarCollapsed: boolean;
  detectedEngines: DetectedEngines | null;
  agyModels: AgyModelOption[];
  agyUsage: AgyUsageItem[];
}

interface AgentStoreActions {
  setHasHydrated: (v: boolean) => void;
  setActiveNav: (nav: ActiveNav) => void;
  setSidebarCollapsed: (v: boolean) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setEngine: (engine: AgentEngine) => void;
  setAgyModel: (model: string) => void;
  setApiThinkingLevel: (level: ThinkingLevel) => void;
  setAutoSelectPerks: (enabled: boolean) => void;
  setPermissionMode: (mode: PermissionMode) => void;
  setAgentMode: (mode: AgentFocusMode) => void;
  setDetectedEngines: (engines: DetectedEngines | null) => void;
  setAgyModels: (models: AgyModelOption[]) => void;
  setAgyUsage: (items: AgyUsageItem[]) => void;
  setSessionAgyConversationId: (sessionId: string, convId: string) => void;

  // Workspaces
  addWorkspace: (dirPath: string) => void;
  removeWorkspace: (dirPath: string) => void;
  setActiveWorkspace: (dirPath: string) => void;

  // Sessions & messages
  createSession: (firstTitle?: string) => ConversationSession;
  selectSession: (id: string | null) => void;
  togglePinSession: (id: string) => void;
  deleteSession: (id: string) => void;
  clearAllSessions: () => void;

  // Multi-Agent Group Chat
  appendGroupMessage: (msg: Omit<GroupChatMessage, 'id' | 'createdAt'>) => GroupChatMessage;
  updateGroupMessage: (id: string, updater: (prev: GroupChatMessage) => GroupChatMessage) => void;
  toggleGroupAgent: (agentId: GroupAgentId) => void;
  clearGroupMessages: () => void;
  appendMessage: (sessionId: string, msg: Omit<ChatMessage, 'id' | 'createdAt'>) => ChatMessage;
  updateMessage: (
    sessionId: string,
    messageId: string,
    updater: (prev: ChatMessage) => ChatMessage
  ) => void;

  // Automations
  addAutomatedTask: (task: Omit<AutomatedTask, 'id'>) => void;
  toggleAutomatedTask: (id: string) => void;
  deleteAutomatedTask: (id: string) => void;
  markAutomatedTaskRun: (id: string) => void;

  // Silent Perk Tracking
  recordPerkUsage: (perkId: GooglePerkId) => void;

  // Companion Panel & Modals
  openCompanion: (url: string, title?: string) => void;
  closeCompanion: () => void;
  openSettingsModal: (tab?: 'gemini' | 'mcp' | 'desktop') => void;
  setSettingsModalOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  requestComposerFocus: () => void;

  // Settings
  updateGeminiSettings: (patch: Partial<GeminiApiSettings>) => void;
  updateDesktopSettings: (patch: Partial<DesktopSettings>) => void;
  setAutoOpenCompanion: (enabled: boolean) => void;
  addMcpServer: (server: Omit<McpServerConfig, 'id'>) => McpServerConfig;
  updateMcpServer: (id: string, patch: Partial<McpServerConfig>) => void;
  deleteMcpServer: (id: string) => void;

  // Backup / Reset
  getPersistedSnapshot: () => HubPersistedState;
  importFullState: (incoming: HubPersistedState, options?: { keepExistingSecrets?: boolean }) => void;
  resetToFactoryDefaults: () => void;
}

export type AgentStore = HubPersistedState & AgentUiState & AgentStoreActions;

export const useAgentStore = create<AgentStore>()(
  persist(
    (set, get) => ({
      ...buildInitialPersisted(),
      hasHydrated: false,
      activeNav: 'chat',
      companionOpen: false,
      companionUrl: 'https://www.youtube.com',
      companionTitle: 'YouTube',
      settingsModalOpen: false,
      settingsInitialTab: 'gemini',
      commandPaletteOpen: false,
      composerFocusNonce: 0,
      sidebarCollapsed: false,
      detectedEngines: null,
      agyModels: [],
      agyUsage: [],

      setHasHydrated: (v) => set({ hasHydrated: v }),
      setActiveNav: (nav) => set({ activeNav: nav }),
      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
      setEngine: (engine) => set({ engine }),
      setAgyModel: (agyModel) => set({ agyModel }),
      setApiThinkingLevel: (apiThinkingLevel) => set({ apiThinkingLevel }),
      setAutoSelectPerks: (autoSelectPerks) => set({ autoSelectPerks }),
      setPermissionMode: (permissionMode) => set({ permissionMode }),
      setAgentMode: (agentMode) => set({ agentMode }),
      setDetectedEngines: (detectedEngines) => set({ detectedEngines }),
      setAgyModels: (agyModels) => set({ agyModels }),
      setAgyUsage: (agyUsage) => set({ agyUsage }),
      setSessionAgyConversationId: (sessionId, convId) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId ? { ...s, agyConversationId: convId } : s
          ),
        })),

      addWorkspace: (rawPath) => {
        const cleaned = rawPath.trim();
        if (!cleaned) return;
        set((state) => {
          const exists = state.workspaces.some(
            (w) => w.toLowerCase() === cleaned.toLowerCase()
          );
          const nextList = exists ? state.workspaces : [cleaned, ...state.workspaces];
          return {
            workspaces: nextList,
            activeWorkspace: cleaned,
            integrations: {
              ...state.integrations,
              desktop: { ...state.integrations.desktop, cliWorkingDir: cleaned },
            },
          };
        });
      },

      removeWorkspace: (dirPath) =>
        set((state) => {
          const nextList = state.workspaces.filter((w) => w !== dirPath);
          const nextActive =
            state.activeWorkspace === dirPath ? nextList[0] ?? '' : state.activeWorkspace;
          return {
            workspaces: nextList,
            activeWorkspace: nextActive,
            integrations: {
              ...state.integrations,
              desktop: { ...state.integrations.desktop, cliWorkingDir: nextActive },
            },
          };
        }),

      setActiveWorkspace: (dirPath) =>
        set((state) => ({
          activeWorkspace: dirPath,
          integrations: {
            ...state.integrations,
            desktop: { ...state.integrations.desktop, cliWorkingDir: dirPath },
          },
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

      addAutomatedTask: (task) =>
        set((state) => ({
          automations: [{ ...task, id: createId('auto') }, ...state.automations],
        })),

      toggleAutomatedTask: (id) =>
        set((state) => ({
          automations: state.automations.map((a) =>
            a.id === id ? { ...a, enabled: !a.enabled } : a
          ),
        })),

      deleteAutomatedTask: (id) =>
        set((state) => ({
          automations: state.automations.filter((a) => a.id !== id),
        })),

      markAutomatedTaskRun: (id) =>
        set((state) => ({
          automations: state.automations.map((a) =>
            a.id === id ? { ...a, lastRunAt: new Date().toISOString() } : a
          ),
        })),

      recordPerkUsage: (perkId) =>
        set((state) => {
          const prev = state.perkUsage[perkId] ?? { perkId, count: 0 };
          return {
            perkUsage: {
              ...state.perkUsage,
              [perkId]: {
                perkId,
                count: prev.count + 1,
                lastUsedAt: new Date().toISOString(),
              },
            },
          };
        }),

      openCompanion: (url, title) =>
        set({
          companionOpen: true,
          companionUrl: url,
          companionTitle: title || 'Google 伴随面板',
        }),

      closeCompanion: () => set({ companionOpen: false }),

      openSettingsModal: (tab = 'gemini') =>
        set({ settingsModalOpen: true, settingsInitialTab: tab }),

      setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
      requestComposerFocus: () =>
        set((s) => ({ composerFocusNonce: s.composerFocusNonce + 1 })),

      updateGeminiSettings: (patch) =>
        set((state) => ({
          integrations: {
            ...state.integrations,
            gemini: { ...state.integrations.gemini, ...patch },
          },
        })),

      updateDesktopSettings: (patch) =>
        set((state) => ({
          integrations: {
            ...state.integrations,
            desktop: { ...state.integrations.desktop, ...patch },
          },
        })),

      setAutoOpenCompanion: (enabled) =>
        set((state) => ({
          integrations: { ...state.integrations, autoOpenCompanion: enabled },
        })),

      addMcpServer: (server) => {
        const created: McpServerConfig = {
          ...server,
          id: createId('mcp'),
          lastStatus: server.lastStatus ?? 'unknown',
        };
        set((state) => ({
          integrations: {
            ...state.integrations,
            mcpServers: [...state.integrations.mcpServers, created],
          },
        }));
        return created;
      },

      updateMcpServer: (id, patch) =>
        set((state) => ({
          integrations: {
            ...state.integrations,
            mcpServers: state.integrations.mcpServers.map((s) =>
              s.id === id ? { ...s, ...patch } : s
            ),
          },
        })),

      deleteMcpServer: (id) =>
        set((state) => ({
          integrations: {
            ...state.integrations,
            mcpServers: state.integrations.mcpServers.filter((s) => s.id !== id),
          },
        })),

      getPersistedSnapshot: () => {
        const s = get();
        return {
          schemaVersion: s.schemaVersion,
          theme: s.theme,
          engine: s.engine,
          agyModel: s.agyModel,
          apiThinkingLevel: s.apiThinkingLevel,
          autoSelectPerks: s.autoSelectPerks,
          permissionMode: s.permissionMode,
          agentMode: s.agentMode,
          workspaces: s.workspaces,
          activeWorkspace: s.activeWorkspace,
          sessions: s.sessions,
          activeSessionId: s.activeSessionId,
          groupMessages: s.groupMessages,
          groupActiveAgents: s.groupActiveAgents,
          automations: s.automations,
          perkUsage: s.perkUsage,
          integrations: s.integrations,
        };
      },

      importFullState: (incoming, options) => {
        const keepSecrets = options?.keepExistingSecrets ?? true;
        const current = get();
        const nextGeminiKey =
          keepSecrets && !incoming.integrations.gemini.apiKey
            ? current.integrations.gemini.apiKey
            : incoming.integrations.gemini.apiKey;
        const authMap = new Map(
          current.integrations.mcpServers.map((s) => [s.id, s.authHeader ?? ''])
        );
        const nextServers = (incoming.integrations.mcpServers ?? []).map((s) => ({
          ...s,
          authHeader: keepSecrets && !s.authHeader ? authMap.get(s.id) ?? '' : s.authHeader,
        }));

        set({
          schemaVersion: HUB_SCHEMA_VERSION,
          theme: incoming.theme ?? current.theme,
          engine: incoming.engine ?? current.engine,
          agyModel: incoming.agyModel ?? current.agyModel,
          apiThinkingLevel: incoming.apiThinkingLevel ?? current.apiThinkingLevel,
          autoSelectPerks: incoming.autoSelectPerks ?? current.autoSelectPerks,
          permissionMode: incoming.permissionMode ?? current.permissionMode,
          agentMode: incoming.agentMode ?? current.agentMode,
          workspaces: incoming.workspaces?.length ? incoming.workspaces : current.workspaces,
          activeWorkspace: incoming.activeWorkspace ?? current.activeWorkspace,
          sessions: incoming.sessions ?? [],
          activeSessionId: incoming.activeSessionId ?? incoming.sessions?.[0]?.id ?? null,
          groupMessages: incoming.groupMessages ?? [],
          groupActiveAgents: incoming.groupActiveAgents?.length
            ? incoming.groupActiveAgents
            : current.groupActiveAgents,
          automations: incoming.automations?.length ? incoming.automations : current.automations,
          perkUsage: { ...createInitialPerkUsage(), ...(incoming.perkUsage ?? {}) },
          integrations: {
            ...defaultIntegrations,
            ...incoming.integrations,
            gemini: { ...defaultIntegrations.gemini, ...incoming.integrations.gemini, apiKey: nextGeminiKey },
            mcpServers: nextServers,
            desktop: { ...defaultIntegrations.desktop, ...(incoming.integrations.desktop ?? {}) },
          },
        });
      },

      resetToFactoryDefaults: () => set(buildInitialPersisted()),
    }),
    {
      name: 'googlehub-agent',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        theme: state.theme,
        engine: state.engine,
        agyModel: state.agyModel,
        apiThinkingLevel: state.apiThinkingLevel,
        autoSelectPerks: state.autoSelectPerks,
        permissionMode: state.permissionMode,
        agentMode: state.agentMode,
        workspaces: state.workspaces,
        activeWorkspace: state.activeWorkspace,
        sessions: state.sessions,
        activeSessionId: state.activeSessionId,
        groupMessages: state.groupMessages,
        groupActiveAgents: state.groupActiveAgents,
        automations: state.automations,
        perkUsage: state.perkUsage,
        integrations: state.integrations,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<HubPersistedState>;
        return {
          ...current,
          ...p,
          theme: p.theme ?? 'dark',
          engine: p.engine ?? 'antigravity',
          agyModel: p.agyModel ?? 'gemini-4-neon-high',
          apiThinkingLevel: p.apiThinkingLevel ?? 'high',
          autoSelectPerks: p.autoSelectPerks ?? true,
          permissionMode: p.permissionMode ?? 'standard',
          agentMode: p.agentMode ?? 'all',
          workspaces: Array.isArray(p.workspaces) && p.workspaces.length ? p.workspaces : current.workspaces,
          activeWorkspace: p.activeWorkspace ?? current.activeWorkspace,
          groupMessages: Array.isArray(p.groupMessages) ? p.groupMessages : [],
          groupActiveAgents:
            Array.isArray(p.groupActiveAgents) && p.groupActiveAgents.length
              ? p.groupActiveAgents
              : ['architect', 'engineer', 'designer', 'critic'],
          automations:
            Array.isArray(p.automations) && p.automations.length
              ? p.automations
              : current.automations,
          perkUsage: { ...createInitialPerkUsage(), ...(p.perkUsage ?? {}) },
          integrations: {
            ...defaultIntegrations,
            ...(p.integrations ?? {}),
            gemini: { ...defaultIntegrations.gemini, ...(p.integrations?.gemini ?? {}) },
            desktop: { ...defaultIntegrations.desktop, ...(p.integrations?.desktop ?? {}) },
          },
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
