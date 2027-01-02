const { isSafeHttpUrl, postJson } = require('./http.cjs');

function modelName(value, fallback = 'gemini-3.8-flash') {
  return String(value ?? '').trim().replace(/^models\//, '') || fallback;
}

function connection(req) {
  const apiKey = String(req.apiKey ?? '').trim();
  const base = (String(req.baseUrl ?? '').trim() || 'https://generativelanguage.googleapis.com')
    .replace(/\/+$/, '');
  if (!apiKey) throw new Error('缺少 Gemini API Key');
  if (!isSafeHttpUrl(base)) throw new Error('Base URL 非法');

  return { apiKey, base };
}

async function geminiModels(req) {
  try {
    const { apiKey, base } = connection(req);
    const models = new Map();
    let token = '';
    for (let page = 0; page < 10; page++) {
      const url = new URL(base + '/v1beta/models');
      url.searchParams.set('pageSize', '100');
      if (token) url.searchParams.set('pageToken', token);
      const response = await fetch(url, {
        headers: { 'x-goog-api-key': apiKey }, redirect: 'error', signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || '获取模型失败');
      for (const item of data.models ?? []) {
        const value = modelName(item.name, '');
        if (!item.supportedGenerationMethods?.includes('generateContent') || !/^gemini-/i.test(value)) continue;
        if (/(image|tts|live|audio|robotics|embedding|computer-use)/i.test(value)) continue;
        models.set(value, { value, label: item.displayName || value });
      }
      token = data.nextPageToken;
      if (!token) break;
    }
    if (!models.size) throw new Error('服务未返回支持对话的 Gemini 模型');
    return { ok: true, models: [...models.values()] };
  } catch (error) {
    return { ok: false, models: [], error: error.message || '读取模型失败' };
  }
}

async function readStream(response, onDelta) {
  const parts = [];
  let buffer = '';
  const decoder = new TextDecoder();
  const consume = line => {
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    const data = JSON.parse(payload);
    if (data.error) throw new Error(data.error.message || '模型响应异常');
    for (const part of data.candidates?.[0]?.content?.parts ?? []) {
      parts.push(part);
      if (part.text && !part.thought) onDelta(part.text);
    }
  };
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) consume(line);
  }
  consume(buffer + decoder.decode());
  if (!parts.length) throw new Error('模型未返回有效内容');
  return { candidates: [{ content: { role: 'model', parts } }] };
}

async function generateContent(req, model, body, timeoutMs = 90_000, signal, onDelta) {
  const { apiKey, base } = connection(req);
  const endpoint = base + '/v1beta/models/' + encodeURIComponent(model);
  const key = 'key=' + encodeURIComponent(apiKey);
  let response;
  if (onDelta) {
    response = await postJson(endpoint + ':streamGenerateContent?alt=sse&' + key, body, timeoutMs, {}, signal);
  }
  if (!response || [404, 405, 501].includes(response.status)) {
    response = await postJson(endpoint + ':generateContent?' + key, body, timeoutMs, {}, signal);
  }
  const streaming = response.ok && onDelta && response.headers.get('content-type')?.includes('text/event-stream');
  const data = streaming ? await readStream(response, onDelta) : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message || `Gemini API 返回 HTTP ${response.status}`);
  }
  if (!data) throw new Error('Gemini API 未返回有效 JSON');
  const content = data.candidates?.[0]?.content;
  const rawContent = Array.isArray(content?.parts) ? content : { role: 'model', parts: [] };
  const text = rawContent.parts
    .filter(part => !part?.thought)
    .map((part) => part?.text)
    .filter((value) => typeof value === 'string')
    .join(streaming ? '' : '\n')
    .trim();
  return { rawContent, text };
}

async function withResult(model, run, fallback = {}) {
  const start = Date.now();
  try {
    const result = await run();
    return { ok: true, model, ...result, durationMs: Date.now() - start };
  } catch (err) {
    const error = err?.name === 'TimeoutError' ? '请求 Gemini API 超时' : err?.message || '调用失败';
    return { ok: false, model, ...fallback, durationMs: Date.now() - start, error };
  }
}

function geminiGenerate(req = {}) {
  const model = modelName(req.model);
  return withResult(model, async () => {
    const prompt = req.ping ? '请仅回复 OK' : String(req.prompt ?? '');
    const { text } = await generateContent(req, model, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    }, req.ping ? 12_000 : 60_000);
    return { text: text || '(模型未返回文本)' };
  });
}

function geminiAgentTurn(req = {}, signal, onText) {
  const model = modelName(req.model);
  return withResult(model, async () => {
    const body = { contents: Array.isArray(req.contents) ? req.contents : [] };
    const instruction = String(req.systemInstruction ?? '').trim();
    if (instruction) body.systemInstruction = { parts: [{ text: instruction }] };
    if (Array.isArray(req.functionDeclarations) && req.functionDeclarations.length) {
      body.tools = [{ functionDeclarations: req.functionDeclarations }];
    }
    if (typeof req.thinkingBudget === 'number' && model.startsWith('gemini-2.5')) {
      body.generationConfig = { thinkingConfig: { thinkingBudget: req.thinkingBudget } };
    }

    if (req.thinkingLevel && /^gemini-[34][.-]/.test(model)) {
      let level = req.thinkingLevel;
      if (level === 'xhigh' && model !== 'gemini-4-neon') level = 'high';
      if (level === 'medium' && model.startsWith('gemini-3-pro')) level = 'high';
      body.generationConfig = { thinkingConfig: { thinkingLevel: level.toUpperCase() } };
    }
    let partial = '';
    const delta = onText && (value => {
      partial += value;
      onText(req.stream ? value : partial);
    });
    const { rawContent, text } = await generateContent(req, model, body, 90_000, signal, delta);
    const functionCalls = rawContent.parts
      .map((part) => part?.functionCall)
      .filter((call) => call?.name)
      .map((call) => ({
        id: typeof call.id === 'string' ? call.id : undefined,
        name: String(call.name),
        args: call.args && typeof call.args === 'object' ? call.args : {},
      }));
    return { rawContent, text, functionCalls };
  }, { text: '', functionCalls: [] });
}

function geminiGenerateImage(req = {}) {
  return withResult(undefined, async () => {
    const prompt = String(req.prompt ?? '').trim();
    if (!prompt) throw new Error('生图描述不能为空');
    const text = req.aspectRatio ? `${prompt}\nAspect ratio: ${req.aspectRatio}` : prompt;
    const body = {
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    };
    let lastError;
    for (const model of ['gemini-3.1-flash-image', 'gemini-2.5-flash-image']) {
      try {
        const { rawContent, text: caption } = await generateContent(req, model, body);
        const image = rawContent.parts.find((part) => part?.inlineData?.data)?.inlineData;
        if (!image) throw new Error(caption || `模型 ${model} 未生成图片字节`);
        const mimeType = image.mimeType || 'image/png';
        return { dataUrl: `data:${mimeType};base64,${image.data}`, mimeType, caption, model };
      } catch (err) {
        if (!/404|NOT_FOUND|not found|not supported/i.test(err.message)) throw err;
        lastError = err;
      }
    }
    throw lastError;
  });
}

function geminiAnalyzeYoutube(req = {}) {
  const model = modelName(req.model, 'gemini-3.8-flash');
  return withResult(model, async () => {
    const fileUri = String(req.url ?? '').trim();
    if (!isSafeHttpUrl(fileUri)) throw new Error('YouTube 链接无效');
    const question = String(req.question || '请总结这个视频的核心内容、关键时间点与可落地要点。').trim();
    const parts = [{ fileData: { fileUri, mimeType: 'video/mp4' } }, { text: question }];
    const { text } = await generateContent(req, model, { contents: [{ role: 'user', parts }] });
    if (!text) throw new Error('未返回视频分析内容');
    return { text };
  });
}

module.exports = { geminiModels, geminiGenerate, geminiAgentTurn, geminiGenerateImage, geminiAnalyzeYoutube };
