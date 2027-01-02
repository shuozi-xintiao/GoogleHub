import type { StoreApi } from 'zustand';
import type {
  ActiveNav,
  AgentEngine,
  AgentFocusMode,
  AppTheme,
  AutomatedTask,
  ChatMessage,
  ConversationSession,
  DesktopSettings,
  GeminiApiSettings,
  GooglePerkId,
  GroupAgentId,
  GroupChatMessage,
  HubPersistedState,
  McpServerConfig,
  PermissionMode,
  ThinkingLevel,
} from '@/types';
import type { AgyModelOption, AgyUsageItem, DetectedEngines } from '@/types/electron';

interface AgentUiState {
  hasHydrated: boolean;
  apiModelOverride: string | null;
  activeNav: ActiveNav;
  companionOpen: boolean;
  companionTab: 'code' | 'preview' | 'web';
  snippet: { text: string; language: string } | null;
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

export interface AgentActions {
  setHasHydrated: (v: boolean) => void;
  setActiveNav: (nav: ActiveNav) => void;
  setSidebarCollapsed: (v: boolean) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setEngine: (engine: AgentEngine) => void;
  setApiModel: (model: string) => void;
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
  showPanel: (tab?: AgentUiState['companionTab']) => void;
  openSnippet: (text: string, language: string, preview: boolean) => void;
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

export type AgentStore = HubPersistedState & AgentUiState & AgentActions;

export type SetAgentState = StoreApi<AgentStore>['setState'];
export type GetAgentState = StoreApi<AgentStore>['getState'];
