const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { app, dialog } = require('electron');
const auth = require('./google-auth.cjs');
const { mcpCall } = require('../shared/mcp.cjs');

const remote = {
  notebook: {
    endpoint: 'https://notebook.googleapis.com/mcp',
    tools: ['ask_notebook', 'read_source_content', 'list_notebooks', 'get_notebook', 'create_notebook', 'create_source', 'list_sources', 'get_source'],
  },
  colab: {
    endpoint: 'https://colaboratory.googleapis.com/mcp',
    tools: ['get_subscription', 'list_runtime_specs', 'list_runtimes', 'create_runtime', 'create_session', 'list_sessions', 'execute_code'],
  },
};

async function json(url, signal, options = {}) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]) });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.error) throw new Error(data?.error?.message || 'Google HTTP ' + response.status);
  if (!data) throw new Error('Google 返回空响应');
  return data;
}

function required(value, limit = 4000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new Error('参数为空或过长');
  return value;
}

async function drive(operation, args, signal) {
  const { bearer } = await auth.credentials('drive');
  const headers = { Authorization: bearer };
  const base = 'https://www.googleapis.com/drive/v3/';
  if (operation === 'drive_list') {
    const result = await json(base + 'files?' + new URLSearchParams({
      q: 'trashed=false', fields: 'files(id,name,mimeType,modifiedTime)', orderBy: 'modifiedTime desc', pageSize: '30',
    }), signal, { headers });
    if (!Array.isArray(result.files)) throw new Error('缺少文件列表');
    return result;
  }
  if (operation === 'drive_space') {
    const result = await json(base + 'about?fields=storageQuota', signal, { headers });
    if (!result.storageQuota) throw new Error('缺少配额信息');
    return result.storageQuota;
  }
  if (operation === 'drive_create') {
    const boundary = randomUUID();
    const name = required(args.name, 180);
    const text = required(args.content, 500000);
    const metadata = JSON.stringify({ name, mimeType: 'text/plain' });
    const body = [
      '--' + boundary, 'Content-Type: application/json; charset=UTF-8', '', metadata,
      '--' + boundary, 'Content-Type: text/plain; charset=UTF-8', '', text, '--' + boundary + '--', '',
    ].join('\r\n');
    headers['Content-Type'] = 'multipart/related; boundary=' + boundary;
    const file = await json('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size', signal,
      { method: 'POST', body, headers });
    if (!file.id) throw new Error('未返回文件 ID');
    return file;
  }
  throw new Error('未支持的 Drive 操作');
}

async function video(args, apiKey, signal) {
  const response = await json('https://generativelanguage.googleapis.com/v1beta/interactions', signal, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': required(apiKey) },
    body: JSON.stringify({ model: 'gemini-omni-1.2-flash', input: required(args.prompt) }),
  });
  const part = response.steps?.filter(step => step.type === 'model_output').flatMap(step => step.content)
    .find(item => item?.type === 'video' && item.mime_type === 'video/mp4');
  if (response.status !== 'completed' || !part?.data) throw new Error('视频未完成：' + (response.status || '未返回视频'));
  const bytes = Buffer.from(part.data, 'base64');
  if (bytes.toString('ascii', 4, 8) !== 'ftyp') throw new Error('视频格式异常');
  const file = path.join(app.getPath('downloads'), 'GoogleHub-' + randomUUID() + '.mp4');
  await fs.writeFile(file, bytes, { flag: 'wx', signal });
  return { path: file, bytes: bytes.length, model: 'gemini-omni-1.2-flash' };
}

async function cloud(operation, args, signal) {
  if (operation === 'list_notebook_tools' || operation === 'list_colab_tools') {
    const service = operation === 'list_notebook_tools' ? remote.notebook : remote.colab;
    const version = '2026-07-28';
    const response = await json(service.endpoint, signal, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'Mcp-Method': 'tools/list', 'MCP-Protocol-Version': version },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': version } } }),
    });
    const available = response.result?.tools?.map(item => item.name).filter(name => service.tools.includes(name));
    if (!available?.length) throw new Error('未发现可用的远程工具');
    return { title: '服务可达 · ' + available.length + ' 个工具，未验证账号', available };
  }
  if (operation.startsWith('drive_')) return drive(operation, args, signal);
  if (operation === 'youtube_info') {
    const input = new URL(required(args.url));
    if (!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(input.hostname)) throw new Error('需要 YouTube 地址');
    const id = input.searchParams.get('v') || input.pathname.split('/').at(-1);
    if (!/^[\w-]{11}$/.test(id)) throw new Error('YouTube 视频 ID 无效');
    const url = 'https://www.youtube.com/watch?v=' + id;
    const result = await json('https://www.youtube.com/oembed?' + new URLSearchParams({ url, format: 'json' }), signal);
    if (!result.title || !result.author_name) throw new Error('视频未返回标题和作者');
    return { id, title: result.title, author: result.author_name, source: 'YouTube oEmbed', contentAnalyzed: false };
  }
  const service = Object.keys(remote).find(key => remote[key].tools.includes(operation));
  if (!service) throw new Error('工具未接入：' + operation);
  const { bearer, project } = await auth.credentials(service);
  const params = { ...args };
  if (operation === 'create_runtime') params.requestId = randomUUID();
  if (operation === 'execute_code' && params.session) params.executionId = randomUUID();
  const response = await mcpCall({
    endpoint: remote[service].endpoint, toolName: operation, args: params, authHeader: bearer,
  }, signal, project);
  if (!response.ok) throw new Error(response.error);
  let result = response.result.structuredContent;
  if (!result) {
    const text = response.result.content?.filter(part => part.type === 'text').map(part => part.text).join('\n');
    if (!text) throw new Error('未获得云端结果');
    try { result = JSON.parse(text); } catch { result = { text }; }
  }
  if (result.executionError || result.error || result.state === 'FAILED') throw new Error('云端执行失败：' + JSON.stringify(result.executionError || result.error || result.state).slice(0, 400));
  return JSON.parse(JSON.stringify(result, (key, value) => /connectionInfo|token|secret|authorization/i.test(key) ? undefined : value));
}

function registerGoogle(ipcMain, getWindow, requests) {
  const trusted = event => {
    const main = getWindow();
    if (!main || event.sender !== main.webContents || event.senderFrame !== main.webContents.mainFrame ||
      !event.senderFrame.url.startsWith('app://hub/')) throw new Error('仅限 GoogleHub 主窗口');
    return main;
  };
  ipcMain.handle('google:connection', async (event, action, service) => {
    try {
      const parent = trusted(event);
      if (action === 'connect') await auth.authorize(parent, service);
      if (action === 'disconnect') auth.disconnect(service);
      return { ok: true, services: auth.connections() };
    } catch (error) { return { ok: false, error: error.message }; }
  });
  ipcMain.handle('google:execute', async (event, request) => {
    const controller = new AbortController();
    const { signal } = controller;
    let release;
    try {
      const parent = trusted(event);
      const { operation, args, requestId, readonly, apiKey } = request;
      release = requests.track(event.sender, requestId, () => controller.abort());
      if (!/^(list_|get_|ask_notebook$|read_source_content$|drive_list$|drive_space$|youtube_info$)/.test(operation)) {
        if (readonly) throw new Error('当前只读模式禁止云端写入、生成和运行代码');
        const result = await dialog.showMessageBox(parent, {
          type: 'question', title: 'GoogleHub · Google 服务',
          message: operation === 'generate_video' ? '通过 Gemini API 生成视频？可能单独计费。' : '确认执行云端操作：' + operation,
          detail: JSON.stringify(args, null, 2).slice(0, 1600), buttons: ['取消', '执行'], cancelId: 0, defaultId: 0, noLink: true,
        });
        if (result.response !== 1) throw new Error('用户已取消，请勿重试');
      }
      signal.throwIfAborted();
      const data = operation === 'generate_video' ? await video(args, apiKey, signal) : await cloud(operation, args, signal);
      return { ok: true, data };
    } catch (error) { return { ok: false, error: error.message }; }
    finally { release?.(); }
  });
}

module.exports = { registerGoogle, cloud };
