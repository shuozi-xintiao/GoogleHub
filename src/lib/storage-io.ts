import {
  HUB_SCHEMA_VERSION,
  type HubExportBundle,
  type HubPersistedState,
} from '@/types';

export function createExportBundle(
  state: HubPersistedState,
  options: { redactSecrets?: boolean } = { redactSecrets: true }
): HubExportBundle {
  const redact = options.redactSecrets ?? true;
  const cloned: HubPersistedState = JSON.parse(JSON.stringify(state));

  if (redact) {
    cloned.integrations.gemini.apiKey = '';
    cloned.integrations.mcpServers = cloned.integrations.mcpServers.map((s) => ({
      ...s,
      authHeader: '',
    }));
  }

  return {
    app: 'googlehub',
    schemaVersion: HUB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    redactedSecrets: redact,
    data: cloned,
  };
}

export function downloadTextFile(
  fileName: string,
  content: string,
  mime = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJsonBundle(bundle: HubExportBundle): void {
  const datePart = new Date().toISOString().slice(0, 10);
  downloadTextFile(
    `googlehub-backup-${datePart}.json`,
    JSON.stringify(bundle, null, 2),
    'application/json;charset=utf-8'
  );
}

export type ParseImportResult =
  | { ok: true; state: HubPersistedState; warnings: string[] }
  | { ok: false; error: string };

export function parseAndValidateImportBundle(rawText: string): ParseImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSON 格式解析失败，请检查文件是否完整。' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '配置文件根节点必须为 JSON 对象。' };
  }

  const obj = parsed as Partial<HubExportBundle> & Partial<HubPersistedState>;
  const isHubBundle = obj.app === 'googlehub' || obj.app === 'google-ai-pro-hub';
  const data = isHubBundle && obj.data ? obj.data : obj;

  if (!data.integrations || typeof data.integrations !== 'object') {
    return {
      ok: false,
      error: '缺少 integrations 配置字段，请确认这是由 GoogleHub 导出的备份文件。',
    };
  }

  const warnings: string[] = [];
  if (isHubBundle && obj.redactedSecrets) {
    warnings.push('检测到此备份已脱敏密钥，导入后将保留当前本地已填的 API Key 与 MCP 鉴权头。');
  }

  return {
    ok: true,
    warnings,
    state: {
      schemaVersion: HUB_SCHEMA_VERSION,
      theme: data.theme ?? 'light',
      engine: data.engine ?? 'antigravity',
      agyModel: data.agyModel ?? 'gemini-4-neon-high',
      apiThinkingLevel: data.apiThinkingLevel ?? 'high',
      autoSelectPerks: data.autoSelectPerks ?? true,
      permissionMode: data.permissionMode ?? 'standard',
      agentMode: data.agentMode ?? 'all',
      workspaces: Array.isArray(data.workspaces) ? data.workspaces : [],
      activeWorkspace: data.activeWorkspace ?? '',
      sessions: Array.isArray(data.sessions) ? data.sessions : [],
      activeSessionId: data.activeSessionId ?? null,
      groupMessages: Array.isArray(data.groupMessages) ? data.groupMessages : [],
      groupActiveAgents:
        Array.isArray(data.groupActiveAgents) && data.groupActiveAgents.length
          ? data.groupActiveAgents
          : ['architect', 'engineer', 'designer', 'critic'],
      automations: Array.isArray(data.automations) ? data.automations : [],
      perkUsage: (data.perkUsage ?? {}) as HubPersistedState['perkUsage'],
      integrations: {
        gemini: data.integrations.gemini ?? {
          apiKey: '',
          defaultModel: 'gemini-2.5-pro',
          baseUrl: '',
          enabled: true,
        },
        mcpServers: Array.isArray(data.integrations.mcpServers)
          ? data.integrations.mcpServers
          : [],
        desktop: data.integrations.desktop ?? {
          minimizeToTray: true,
          globalShortcut: 'Alt+Shift+G',
          cliWorkingDir: '',
        },
        autoOpenCompanion: data.integrations.autoOpenCompanion ?? true,
      },
    },
  };
}
