import { DEFAULT_API_MODEL } from '@/data/models';
import {
  HUB_SCHEMA_VERSION,
  type AutomatedTask,
  type GooglePerkId,
  type HubPersistedState,
  type IntegrationSettings,
  type PerkUsageRecord,
} from '@/types';
import { GOOGLE_PERKS } from '@/data/google-perks';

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
    defaultModel: DEFAULT_API_MODEL,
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

export function buildInitialPersisted(): HubPersistedState {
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
      gemini: { ...defaultIntegrations.gemini },
      desktop: { ...defaultIntegrations.desktop },
      mcpServers: defaultIntegrations.mcpServers.map((server) => ({ ...server, discoveredTools: [] })),
    },
  };
}

export function persistedSnapshot(state: HubPersistedState): HubPersistedState {
  return {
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
  };
}

function choice<Value extends string>(value: unknown, allowed: Value[], fallback: Value): Value {
  return allowed.find((option) => option === value) ?? fallback;
}

function stringOr(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function booleanOr(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizeHubState(data: Partial<HubPersistedState>): HubPersistedState {
  const defaults = buildInitialPersisted();
  const integrations = data.integrations;
  const gemini = integrations?.gemini;
  const catalog = Array.isArray(gemini?.catalog)
    ? gemini.catalog.filter(item => typeof item?.value === 'string' && typeof item?.label === 'string')
    : [];
  const desktop = integrations?.desktop;
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  const activeSessionId = data.activeSessionId === null
    ? null
    : sessions.find((session) => session.id === data.activeSessionId)?.id ?? sessions[0]?.id ?? null;
  const agents = Array.isArray(data.groupActiveAgents)
    ? data.groupActiveAgents.filter((agent) => defaults.groupActiveAgents.includes(agent))
    : [];

  return {
    schemaVersion: HUB_SCHEMA_VERSION,
    theme: choice(data.theme, ['light', 'dark'], defaults.theme),
    engine: choice(data.engine, ['antigravity', 'gemini-api', 'gemini-cli'], defaults.engine),
    agyModel: stringOr(data.agyModel, defaults.agyModel),
    apiThinkingLevel: choice(data.apiThinkingLevel, ['low', 'medium', 'high', 'xhigh'], defaults.apiThinkingLevel),
    autoSelectPerks: booleanOr(data.autoSelectPerks, defaults.autoSelectPerks),
    permissionMode: choice(data.permissionMode, ['standard', 'readonly', 'full'], defaults.permissionMode),
    agentMode: choice(data.agentMode, ['dev', 'creator', 'all'], defaults.agentMode),
    workspaces: Array.isArray(data.workspaces)
      ? data.workspaces.filter((item) => typeof item === 'string')
      : [],
    activeWorkspace: stringOr(data.activeWorkspace),
    sessions,
    activeSessionId,
    groupMessages: Array.isArray(data.groupMessages) ? data.groupMessages : [],
    groupActiveAgents: agents.length ? agents : defaults.groupActiveAgents,
    automations: Array.isArray(data.automations) ? data.automations : defaults.automations,
    perkUsage: data.schemaVersion === HUB_SCHEMA_VERSION ? { ...defaults.perkUsage, ...data.perkUsage } : defaults.perkUsage,
    integrations: {
      gemini: {
        catalog: catalog.length ? catalog : undefined,
        apiKey: stringOr(gemini?.apiKey),
        defaultModel: stringOr(gemini?.defaultModel, defaults.integrations.gemini.defaultModel),
        baseUrl: stringOr(gemini?.baseUrl),
        enabled: booleanOr(gemini?.enabled, defaults.integrations.gemini.enabled),
      },
      desktop: {
        minimizeToTray: booleanOr(desktop?.minimizeToTray, defaults.integrations.desktop.minimizeToTray),
        globalShortcut: stringOr(desktop?.globalShortcut, defaults.integrations.desktop.globalShortcut),
        cliWorkingDir: stringOr(desktop?.cliWorkingDir),
      },
      mcpServers: Array.isArray(integrations?.mcpServers)
        ? integrations.mcpServers
        : defaults.integrations.mcpServers,
      autoOpenCompanion: booleanOr(integrations?.autoOpenCompanion, defaults.integrations.autoOpenCompanion),
    },
  };
}

export function restoreBackup(
  incoming: HubPersistedState,
  current: IntegrationSettings,
  keepExistingSecrets = true
): HubPersistedState {
  const state = normalizeHubState(incoming);
  if (!keepExistingSecrets) return state;

  const { gemini, mcpServers } = state.integrations;
  const normalizeUrl = (url?: string) => (url ?? '').trim().replace(/\/+$/, '');
  if (!gemini.apiKey && normalizeUrl(gemini.baseUrl) === normalizeUrl(current.gemini.baseUrl)) {
    gemini.apiKey = current.gemini.apiKey;
  }
  const previous = new Map(current.mcpServers.map((server) => [server.id, server]));
  state.integrations.mcpServers = mcpServers.map((server) => {
    const match = previous.get(server.id);
    if (!match || server.authHeader || match.endpoint.trim() !== server.endpoint.trim()) return server;
    return { ...server, authHeader: match.authHeader ?? '' };
  });
  return state;
}
