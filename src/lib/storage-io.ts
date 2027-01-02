import { normalizeHubState } from './hub-state';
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

  if (!data.integrations || typeof data.integrations !== 'object' || Array.isArray(data.integrations)) {
    return {
      ok: false,
      error: '缺少 integrations 配置字段，请确认这是由 GoogleHub 导出的备份文件。',
    };
  }

  const { sessions, groupMessages, automations, integrations } = data;
  const servers = integrations.mcpServers;
  if (sessions != null && (!Array.isArray(sessions) || sessions.some((session) =>
    typeof session?.id !== 'string' || typeof session.title !== 'string' ||
    !Array.isArray(session.messages) || session.messages.some((message) =>
      typeof message?.content !== 'string' ||
      (message.steps != null && !Array.isArray(message.steps)) ||
      (message.artifacts != null && !Array.isArray(message.artifacts))
    )
  ))) return { ok: false, error: '备份文件中的会话或消息格式不正确。' };

  if (servers != null && (!Array.isArray(servers) || servers.some((server) =>
    typeof server?.id !== 'string' || typeof server.endpoint !== 'string' ||
    typeof server.name !== 'string' || (server.authHeader != null && typeof server.authHeader !== 'string')
  ))) return { ok: false, error: '备份文件中的 MCP 服务格式不正确。' };

  if (groupMessages != null && (!Array.isArray(groupMessages) ||
    groupMessages.some((message) => typeof message?.content !== 'string'))) {
    return { ok: false, error: '备份文件中的群聊消息格式不正确。' };
  }
  if (automations != null && (!Array.isArray(automations) ||
    automations.some((task) => typeof task?.prompt !== 'string' || typeof task.title !== 'string'))) {
    return { ok: false, error: '备份文件中的自动化任务格式不正确。' };
  }

  const warnings: string[] = [];
  if (isHubBundle && obj.redactedSecrets) {
    warnings.push('此备份已脱敏，仅为地址匹配的服务保留本地 API Key 与 MCP 鉴权头。');
  }
  return { ok: true, warnings, state: normalizeHubState(data) };
}
