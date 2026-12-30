import type {
  AgentEngine,
  AgentFocusMode,
  AppTheme,
  AutomatedTask,
  ConversationSession,
  GooglePerkId,
  IntegrationSettings,
  PerkUsageRecord,
  PermissionMode,
} from './agent';

export * from './agent';

export const HUB_SCHEMA_VERSION = 4 as const;

export interface HubPersistedState {
  schemaVersion: number;
  theme: AppTheme;
  engine: AgentEngine;
  agyModel: string;
  autoSelectPerks: boolean;
  permissionMode: PermissionMode;
  agentMode: AgentFocusMode;
  workspaces: string[];
  activeWorkspace: string;
  sessions: ConversationSession[];
  activeSessionId: string | null;
  automations: AutomatedTask[];
  perkUsage: Record<GooglePerkId, PerkUsageRecord>;
  integrations: IntegrationSettings;
}

export interface HubExportBundle {
  app: 'googlehub' | 'google-ai-pro-hub';
  schemaVersion: number;
  exportedAt: string;
  redactedSecrets: boolean;
  data: HubPersistedState;
}
