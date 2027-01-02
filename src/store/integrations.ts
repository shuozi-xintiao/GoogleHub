import type { HubPersistedState, McpServerConfig } from '@/types';
import { createId } from '@/lib/utils';
import type { AgentActions, SetAgentState } from './types';

function workspacePatch(state: HubPersistedState, activeWorkspace: string, workspaces = state.workspaces) {
  return {
    workspaces,
    activeWorkspace,
    integrations: {
      ...state.integrations,
      desktop: { ...state.integrations.desktop, cliWorkingDir: activeWorkspace },
    },
  };
}

export function integrationActions(set: SetAgentState) {
  return {
    addWorkspace: (rawPath) => {
      const path = rawPath.trim();
      if (!path) return;
      set((state) => {
        const existing = state.workspaces.find((item) => item.toLowerCase() === path.toLowerCase());
        return existing
          ? workspacePatch(state, existing)
          : workspacePatch(state, path, [path, ...state.workspaces]);
      });
    },

    removeWorkspace: (path) => set((state) => {
      const next = state.workspaces.filter((item) => item !== path);
      return workspacePatch(state, state.activeWorkspace === path ? next[0] ?? '' : state.activeWorkspace, next);
    }),

    setActiveWorkspace: (path) => set((state) => workspacePatch(state, path)),

    updateGeminiSettings: (patch) =>
      set((state) => ({
        apiModelOverride: (patch.defaultModel && patch.defaultModel !== state.integrations.gemini.defaultModel)
          || (patch.catalog && !patch.catalog.some(item => item.value === state.apiModelOverride))
          ? null
          : state.apiModelOverride,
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
  } satisfies Partial<AgentActions>;
}
