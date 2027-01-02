'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createId } from '@/lib/utils';
import { buildInitialPersisted, normalizeHubState, persistedSnapshot, restoreBackup } from '@/lib/hub-state';
import type { HubPersistedState } from '@/types';
import type { AgentStore } from './types';
import { conversationActions } from './conversations';
import { integrationActions } from './integrations';

export type { AgentStore } from './types';

export const useAgentStore = create<AgentStore>()(
  persist<AgentStore, [], [], HubPersistedState>(
    (set, get) => ({
      ...buildInitialPersisted(),
      hasHydrated: false,
      apiModelOverride: null,
      setApiModel: (apiModelOverride) => set({ apiModelOverride }),
      activeNav: 'chat',
      companionOpen: false,
      companionTab: 'code',
      snippet: null,
      companionUrl: '',
      companionTitle: '',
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
      ...conversationActions(set, get),
      ...integrationActions(set),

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
          companionTab: 'web',
          companionUrl: url,
          companionTitle: title || 'Google 伴随面板',
        }),

      showPanel: (tab = get().companionTab) => set({ companionOpen: true, companionTab: tab }),
      openSnippet: (text, language, preview) => set({
        companionOpen: true, companionTab: preview ? 'preview' : 'code', snippet: { text, language },
      }),
      closeCompanion: () => set({ companionOpen: false }),

      openSettingsModal: (tab = 'gemini') =>
        set({ settingsModalOpen: true, settingsInitialTab: tab }),

      setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
      requestComposerFocus: () =>
        set((s) => ({ composerFocusNonce: s.composerFocusNonce + 1 })),

      getPersistedSnapshot: () => persistedSnapshot(get()),
      importFullState: (incoming, options) => set({
        ...restoreBackup(incoming, get().integrations, options?.keepExistingSecrets),
        apiModelOverride: null,
      }),
      resetToFactoryDefaults: () => set({ ...buildInitialPersisted(), apiModelOverride: null }),
    }),
    {
      name: 'googlehub-agent',
      storage: createJSONStorage(() => localStorage),
      partialize: persistedSnapshot,
      merge: (persisted, current) => ({
        ...current,
        ...normalizeHubState((persisted ?? {}) as Partial<HubPersistedState>),
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
