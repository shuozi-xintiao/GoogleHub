export type GooglePerkId =
  | 'gemini'
  | 'nano-banana'
  | 'youtube'
  | 'colab'
  | 'notebooklm'
  | 'flow-veo'
  | 'local-dev'
  | 'ai-studio'
  | 'drive'
  | 'mcp';

export type PerkMode = 'api' | 'mcp' | 'local' | 'companion';

export type AccentColor = 'violet' | 'blue' | 'emerald' | 'amber' | 'rose' | 'cyan';

export type AppTheme = 'light' | 'dark';

export type PermissionMode = 'full' | 'standard' | 'readonly';

export type AgentFocusMode = 'all' | 'dev' | 'creator';

export type ActiveNav = 'chat' | 'group' | 'perks' | 'automations' | 'artifacts';

export type ThinkingLevel = 'low' | 'medium' | 'high' | 'xhigh';

export type GroupAgentId = 'architect' | 'engineer' | 'designer' | 'critic';

export interface GroupChatMessage {
  id: string;
  senderType: 'user' | 'agent' | 'summary';
  agentId?: GroupAgentId;
  senderName: string;
  senderRole?: string;
  content: string;
  createdAt: string;
}

export type AgentEngine = 'antigravity' | 'gemini-api' | 'gemini-cli';

export const ENGINE_LABELS: Record<AgentEngine, string> = {
  antigravity: 'Antigravity',
  'gemini-api': 'Gemini API',
  'gemini-cli': 'Gemini CLI',
};

export interface GooglePerk {
  id: GooglePerkId;
  name: string;
  shortLabel: string;
  description: string;
  category: string;
  officialUrl: string;
  mode: PerkMode;
  accentColor: AccentColor;
  icon: string;
  idleMicroTip: string;
  suggestedPrompt: string;
  monthlyValueUsd: number;
}

export interface AgentToolStep {
  id: string;
  toolName: string;
  perkId: GooglePerkId;
  title: string;
  status: 'running' | 'done' | 'error';
  summary: string;
  detail?: string;
  durationMs?: number;
}

export interface ImageArtifact {
  type: 'image';
  id: string;
  dataUrl: string;
  mimeType?: string;
  prompt: string;
  model?: string;
}

export interface NotebookArtifact {
  type: 'notebook';
  id: string;
  title: string;
  filename: string;
  ipynbJson: string;
  cellCount: number;
}

export interface PerkHandoffArtifact {
  type: 'perk-handoff';
  id: string;
  perkId: GooglePerkId;
  title: string;
  url: string;
  prompt?: string;
  actionLabel: string;
}

export interface YoutubeCardArtifact {
  type: 'youtube-card';
  id: string;
  url: string;
  videoId?: string;
  title: string;
}

export type AgentArtifact =
  | ImageArtifact
  | NotebookArtifact
  | PerkHandoffArtifact
  | YoutubeCardArtifact;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  steps?: AgentToolStep[];
  artifacts?: AgentArtifact[];
  model?: string;
  createdAt: string;
}

export interface ConversationSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  workspacePath?: string;
  agyConversationId?: string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AutomatedTask {
  id: string;
  title: string;
  description: string;
  prompt: string;
  schedule: 'manual' | 'daily' | 'weekly';
  enabled: boolean;
  lastRunAt?: string;
}

export interface PerkUsageRecord {
  perkId: GooglePerkId;
  count: number;
  lastUsedAt?: string;
}

export interface GeminiApiSettings {
  catalog?: import('@/data/models').ApiModel[];
  apiKey: string;
  defaultModel: string;
  baseUrl?: string;
  enabled: boolean;
}

export type McpTransport = 'streamable-http' | 'sse' | 'stdio-bridge';

export interface McpServerConfig {
  id: string;
  name: string;
  endpoint: string;
  transport: McpTransport;
  authHeader?: string;
  enabled: boolean;
  lastStatus?: 'online' | 'offline' | 'unknown';
  discoveredTools?: string[];
}

export interface DesktopSettings {
  minimizeToTray: boolean;
  globalShortcut: string;
  cliWorkingDir: string;
}

export interface IntegrationSettings {
  gemini: GeminiApiSettings;
  mcpServers: McpServerConfig[];
  desktop: DesktopSettings;
  autoOpenCompanion: boolean;
}

export interface SlashIntent {
  cmd: string;
  label: string;
  perkId: GooglePerkId;
  hint: string;
  template: string;
}

export const PERMISSION_MODE_LABELS: Record<PermissionMode, string> = {
  full: '完全权限',
  standard: '标准模式',
  readonly: '仅只读',
};

export const AGENT_FOCUS_LABELS: Record<AgentFocusMode, string> = {
  all: '全部权益',
  dev: '开发模式',
  creator: '创作模式',
};
