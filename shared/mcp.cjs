const { isSafeHttpUrl, postJson } = require('./http.cjs');

async function parseReply(response, id) {
  if (!response.ok) {
    const message = (await response.json().catch(() => null))?.error?.message;
    throw new Error(message || 'MCP HTTP ' + response.status);
  }
  if (!response.headers.get('content-type')?.includes('text/event-stream')) return response.json();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const packets = pending.split(/\r?\n\r?\n/);
      pending = done ? '' : packets.pop();
      for (const packet of packets) {
        const data = packet.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5)).join('\n');
        if (!data.trim()) continue;
        const message = JSON.parse(data);
        if (message.id === id) return message;
      }
      if (done) throw new Error('MCP 事件流缺少请求结果');
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function request(req, method, params, signal, project) {
  const endpoint = String(req.endpoint ?? '').trim();
  if (!isSafeHttpUrl(endpoint)) throw new Error('MCP Endpoint 非法');
  const headers = { Accept: 'application/json, text/event-stream' };
  if (req.authHeader) headers.Authorization = req.authHeader;
  if (project) headers['x-goog-user-project'] = project;
  const send = async (name, data, notify = false) => {
    const id = crypto.randomUUID();
    const body = { jsonrpc: '2.0', method: name, params: data };
    if (!notify) body.id = id;
    const res = await postJson(endpoint, body, name === 'tools/call' ? 180000 : 15000, headers, signal);
    if (notify && res.ok) {
      await res.body?.cancel();
      return;
    }
    const reply = await parseReply(res, id);
    if (reply?.error) throw new Error(reply.error.message || 'MCP 协议错误');
    if (reply?.id !== id || !reply.result || typeof reply.result !== 'object') throw new Error('MCP 响应无效或 ID 不匹配');
    const session = res.headers.get('mcp-session-id');
    if (session) headers['Mcp-Session-Id'] = session;
    return reply.result;
  };
  const version = '2025-06-18';
  if (!project) {
    const init = await send('initialize', { protocolVersion: version, capabilities: {}, clientInfo: { name: 'GoogleHub', version: '1.5.0' } });
    if (!init.protocolVersion) throw new Error('MCP 服务未完成初始化');
    headers['MCP-Protocol-Version'] = init.protocolVersion;
    await send('notifications/initialized', {}, true);
  } else {
    const revision = '2026-07-28';
    headers['MCP-Protocol-Version'] = revision;
    headers['Mcp-Method'] = method;
    headers['Mcp-Name'] = params.name;
    params._meta = { 'io.modelcontextprotocol/protocolVersion': revision };
  }
  return send(method, params);
}

async function mcpHealth(req = {}) {
  try {
    const { tools } = await request(req, 'tools/list', {});
    if (!Array.isArray(tools)) throw new Error('服务未返回工具列表');
    const discoveredTools = tools.map(tool => tool?.name).filter(name => typeof name === 'string');
    return { ok: true, status: 'online', discoveredTools, message: '已发现 ' + discoveredTools.length + ' 个工具' };
  } catch (err) {
    return { ok: false, status: 'offline', discoveredTools: [], message: err.message };
  }
}

async function mcpCall(req = {}, signal, project) {
  const start = Date.now();
  try {
    const name = String(req.toolName ?? '').trim();
    if (!name) throw new Error('缺少工具名称');
    const result = await request(req, 'tools/call', { name, arguments: req.args ?? {} }, signal, project);
    if (result.isError || result.structuredContent?.executionError) {
      throw new Error(result.content?.find(part => part.type === 'text')?.text?.slice(0, 350) || '远端工具执行失败');
    }
    if (!result.structuredContent && !Array.isArray(result.content)) throw new Error('未返回工具结果');
    return { ok: true, durationMs: Date.now() - start, result };
  } catch (err) {
    return { ok: false, durationMs: Date.now() - start, error: err.message };
  }
}

module.exports = { mcpHealth, mcpCall };
