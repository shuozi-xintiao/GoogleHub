import type { GooglePerkId, IntegrationSettings } from '@/types';
import { listGeminiModels } from '@/lib/desktop-bridge';
import { createId } from '@/lib/utils';

export const services: Record<string, [GooglePerkId, string, string]> = {
  account_quota: ['gemini', 'Antigravity · 账号实时额度', '{}'],
  api_models: ['ai-studio', 'Gemini API · 查询可用模型', '{}'],
  youtube_info: ['youtube', 'YouTube · 标题与作者（不分析内容）', '{url}'],
  drive_space: ['drive', 'Drive · 容量和用量', '{}'],
  drive_list: ['drive', 'Drive · 列出应用可见文件', '{}'],
  drive_create: ['drive', 'Drive · 创建文本文件', '{name,content}'],
  list_notebook_tools: ['notebooklm', 'Notebook · 服务目录（不验证账号）', '{}'],
  ask_notebook: ['notebooklm', 'Gemini Notebook · 基于来源回答', '{name:"notebooks/ID",query}'],
  read_source_content: ['notebooklm', 'Gemini Notebook · 读取来源文本', '{name:"notebooks/ID/sources/ID",maxLength:6000,offset:0}'],
  list_notebooks: ['notebooklm', 'Gemini Notebook · 列出笔记本', '{pageSize:10}'],
  create_notebook: ['notebooklm', 'Gemini Notebook · 新建笔记本', '{notebook:{displayName}}'],
  get_notebook: ['notebooklm', 'Gemini Notebook · 读取笔记本信息', '{name:"notebooks/ID"}'],
  create_source: ['notebooklm', 'Gemini Notebook · 添加来源', '{parent:"notebooks/ID",source:{displayName,webContent:{url}}} 或 source:{displayName,mimeType:"text/markdown",textContent:{content}}'],
  list_sources: ['notebooklm', 'Gemini Notebook · 来源列表', '{parent:"notebooks/ID"}'],
  get_source: ['notebooklm', 'Gemini Notebook · 检查来源状态', '{name:"notebooks/ID/sources/ID"}'],
  list_colab_tools: ['colab', 'Colab · 服务目录（不验证账号）', '{}'],
  get_subscription: ['colab', 'Colab · 查询实际订阅类型', '{}'],
  list_runtime_specs: ['colab', 'Colab · 查询可用 CPU/GPU', '{}'],
  list_runtimes: ['colab', 'Colab · 查询运行时', '{}'],
  create_runtime: ['colab', 'Colab · 创建运行时', '{runtime:{runtimeSpec}} 使用可用规格，优先复用已有运行时'],
  create_session: ['colab', 'Colab · 创建会话', '{parent:"runtimes/ID"}'],
  list_sessions: ['colab', 'Colab · 查看会话', '{parent:"runtimes/ID"}'],
  execute_code: ['colab', 'Colab · 执行 Python', '{runtime:"runtimes/ID",code} 或 {session:"runtimes/ID/sessions/ID",code}'],
  generate_video: ['flow-veo', 'Gemini Omni · 生成视频（独立 API）', '{prompt}，保存至下载目录，不代表 Flow 订阅'],
};

export const descriptions = Object.entries(services).map(([name, [, title, args]]) =>
  name + ': ' + title + ' ' + args).join('\n');

export function failed(error: string) {
  return { ok: false, summary: error, modelPayload: { ok: false, error } };
}

export async function googleTool(name: string, args: Record<string, unknown>, integrations: IntegrationSettings, readonly: boolean, signal?: AbortSignal) {
  const api = typeof window === 'undefined' ? undefined : window.electronAPI;
  const config = integrations.gemini;
  if (name === 'api_models') {
    if (!config.enabled || !config.apiKey) return failed('请配置 Gemini API Key');
    const response = await listGeminiModels({ apiKey: config.apiKey, baseUrl: config.baseUrl || '' });
    if (!response.ok || !response.models?.length) return failed(response.error || '模型列表不可用');
    return {
      ok: true, summary: '服务返回 ' + response.models.length + ' 个可用模型',
      modelPayload: { ok: true, models: response.models.map(item => item.value) },
    };
  }
  if (!api) return failed('请在桌面版使用此工具');
  if (name === 'account_quota') {
    const result = await api.agyUsage();
    if (!result.ok || !result.items.length) return failed(result.error || '未获取到 Antigravity 额度');
    const detail = result.items.map(item => item.group + ' · ' + item.metric + '：' +
      (item.remainingPct === null ? '暂停' : item.remainingPct + '%')).join('\n');
    return { ok: true, summary: '已读取账号额度', detail, modelPayload: { ok: true, items: result.items } };
  }
  if (name === 'generate_video' && (!config.enabled || !config.apiKey ||
    (config.baseUrl && !/^https:\/\/generativelanguage\.googleapis\.com\/?$/.test(config.baseUrl)))) {
    return failed('视频需要官方 Gemini API Key，与 Flow 网页额度分开');
  }
  const requestId = createId('google');
  const abort = () => void api.engineAbort(requestId);
  signal?.throwIfAborted();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await api.googleExecute({
      requestId, operation: name, args, readonly, apiKey: name === 'generate_video' ? config.apiKey : undefined,
    });
    if (!response.ok || !response.data) return failed(response.error || '服务未返回结果');
    const raw = JSON.stringify(response.data);
    return {
      ok: true, summary: String(response.data.title || response.data.name || response.data.path || '已收到服务结果'),
      detail: raw.slice(0, 1200), modelPayload: { ok: true, result: raw.length > 12000 ? raw.slice(0, 12000) : response.data },
    };
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}
