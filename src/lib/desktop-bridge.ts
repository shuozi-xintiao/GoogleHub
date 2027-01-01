import type {
  AgyModelOption,
  AgyUsageItem,
  DetectedEngines,
  ElectronCliRunRequest,
  ElectronCliRunResponse,
  ElectronDesktopPrefs,
  ElectronFsResult,
  ElectronGeminiAgentRequest,
  ElectronGeminiAgentResponse,
  ElectronGeminiImageRequest,
  ElectronGeminiImageResponse,
  ElectronGeminiPingRequest,
  ElectronGeminiPingResponse,
  ElectronGeminiYoutubeRequest,
  ElectronGeminiYoutubeResponse,
  ElectronMcpCallRequest,
  ElectronMcpCallResponse,
  ElectronMcpHealthRequest,
  ElectronMcpHealthResponse,
  EngineChunkEvent,
} from '@/types/electron';
import { createId, isSafeHttpUrl } from '@/lib/utils';

export function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isDesktop);
}

export function getDesktopInfo(): { isDesktop: boolean; platform: string; appVersion: string } {
  if (isElectronDesktop() && window.electronAPI) {
    return {
      isDesktop: true,
      platform: window.electronAPI.platform,
      appVersion: window.electronAPI.appVersion,
    };
  }
  return { isDesktop: false, platform: 'web', appVersion: '1.0.0' };
}

export async function openExternalUrl(url: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSafeHttpUrl(url)) {
    return { ok: false, error: '仅支持打开 http:// 或 https:// 链接' };
  }
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.openExternal(url);
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return { ok: true };
}

function normalizeGeminiBase(baseUrl?: string): string {
  return (baseUrl?.trim() || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
}

export async function callGemini(req: ElectronGeminiPingRequest): Promise<ElectronGeminiPingResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.geminiGenerate(req);
  }
  const start = Date.now();
  const apiKey = req.apiKey.trim();
  const model = (req.model?.trim() || 'gemini-2.5-pro').replace(/^models\//, '');
  const base = normalizeGeminiBase(req.baseUrl);
  if (!apiKey) return { ok: false, error: '请先在设置中配置 Gemini API Key' };
  if (!isSafeHttpUrl(base)) return { ok: false, error: 'Base URL 非法' };
  try {
    const endpoint = `${base}/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: req.ping ? '请仅回复 OK' : req.prompt ?? '' }] }],
      }),
      signal: AbortSignal.timeout(req.ping ? 12_000 : 60_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const durationMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, model, durationMs, error: data.error?.message || `HTTP ${res.status}` };
    }
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .filter(Boolean)
      .join('\n')
      .trim();
    return { ok: true, model, durationMs, text };
  } catch (err) {
    return { ok: false, model, durationMs: Date.now() - start, error: err instanceof Error ? err.message : '请求失败' };
  }
}

export async function runGeminiAgentTurn(
  req: ElectronGeminiAgentRequest
): Promise<ElectronGeminiAgentResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.geminiAgentTurn(req);
  }
  const start = Date.now();
  const apiKey = req.apiKey.trim();
  const model = (req.model?.trim() || 'gemini-2.5-pro').replace(/^models\//, '');
  const base = normalizeGeminiBase(req.baseUrl);
  if (!apiKey) return { ok: false, text: '', functionCalls: [], error: '请先在设置中配置 Gemini API Key' };
  if (!isSafeHttpUrl(base)) return { ok: false, text: '', functionCalls: [], error: 'Base URL 非法' };

  const body: Record<string, unknown> = { contents: req.contents };
  if (req.systemInstruction?.trim()) {
    body.systemInstruction = { parts: [{ text: req.systemInstruction.trim() }] };
  }
  if (req.functionDeclarations?.length) {
    body.tools = [{ functionDeclarations: req.functionDeclarations }];
  }
  if (typeof req.thinkingBudget === 'number' && model.startsWith('gemini-2.5')) {
    body.generationConfig = { thinkingConfig: { thinkingBudget: req.thinkingBudget } };
  }

  try {
    const endpoint = `${base}/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: Array<{
        content?: {
          role: 'model';
          parts: Array<{ text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }>;
        };
      }>;
    };
    const durationMs = Date.now() - start;
    if (!res.ok) {
      return {
        ok: false,
        text: '',
        functionCalls: [],
        model,
        durationMs,
        error: data.error?.message || `Gemini API 返回异常 (${res.status})`,
      };
    }
    const rawContent = data.candidates?.[0]?.content ?? { role: 'model' as const, parts: [] };
    const text = rawContent.parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text ?? '')
      .join('\n')
      .trim();
    const functionCalls = rawContent.parts
      .filter((p) => Boolean(p.functionCall?.name))
      .map((p) => ({
        name: p.functionCall!.name,
        args: p.functionCall!.args ?? {},
      }));
    return { ok: true, text, functionCalls, rawContent, model, durationMs };
  } catch (err) {
    return {
      ok: false,
      text: '',
      functionCalls: [],
      model,
      durationMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Agent 请求失败',
    };
  }
}

export async function generateNanoBananaImage(
  req: ElectronGeminiImageRequest
): Promise<ElectronGeminiImageResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.geminiGenerateImage(req);
  }
  const start = Date.now();
  const base = normalizeGeminiBase(req.baseUrl);
  const apiKey = req.apiKey.trim();
  if (!apiKey) return { ok: false, error: '请先配置 Gemini API Key' };
  const models = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
  let lastError = '未返回图片数据';
  for (const model of models) {
    try {
      const endpoint = `${base}/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: req.aspectRatio ? `${req.prompt}\nAspect ratio: ${req.aspectRatio}` : req.prompt }],
            },
          ],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
        }),
        signal: AbortSignal.timeout(90_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }> };
        }>;
      };
      if (!res.ok) {
        lastError = data.error?.message || `HTTP ${res.status}`;
        continue;
      }
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const img = parts.find((p) => p.inlineData?.data);
      const caption = parts.filter((p) => p.text).map((p) => p.text).join('\n').trim();
      if (img?.inlineData?.data) {
        const mimeType = img.inlineData.mimeType || 'image/png';
        return {
          ok: true,
          dataUrl: `data:${mimeType};base64,${img.inlineData.data}`,
          mimeType,
          caption,
          model,
          durationMs: Date.now() - start,
        };
      }
      lastError = caption || `模型 ${model} 未生成图片`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : '生图失败';
    }
  }
  return { ok: false, durationMs: Date.now() - start, error: lastError };
}

export async function analyzeYoutubeWithGemini(
  req: ElectronGeminiYoutubeRequest
): Promise<ElectronGeminiYoutubeResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.geminiAnalyzeYoutube(req);
  }
  const start = Date.now();
  const base = normalizeGeminiBase(req.baseUrl);
  const model = (req.model?.trim() || 'gemini-2.5-flash').replace(/^models\//, '');
  try {
    const endpoint = `${base}/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(req.apiKey.trim())}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ fileData: { fileUri: req.url, mimeType: 'video/mp4' } }, { text: req.question }],
          },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const durationMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, model, durationMs, error: data.error?.message || `HTTP ${res.status}` };
    }
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .filter(Boolean)
      .join('\n')
      .trim();
    return { ok: true, text, model, durationMs };
  } catch (err) {
    return {
      ok: false,
      model,
      durationMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'YouTube 解析失败',
    };
  }
}

export async function checkMcpHealth(
  req: ElectronMcpHealthRequest
): Promise<ElectronMcpHealthResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.mcpHealth(req);
  }
  if (!isSafeHttpUrl(req.endpoint)) {
    return { ok: false, status: 'offline', discoveredTools: [], message: 'MCP Endpoint 非法' };
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (req.authHeader?.trim()) headers.Authorization = req.authHeader.trim();
    const res = await fetch(req.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 'hub-health-check', method: 'tools/list', params: {} }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) {
      return { ok: false, status: 'offline', discoveredTools: [], message: `HTTP ${res.status}` };
    }
    const data = (await res.json().catch(() => null)) as {
      result?: { tools?: Array<{ name?: string }> };
    } | null;
    const discoveredTools = (data?.result?.tools ?? [])
      .map((t) => t?.name)
      .filter((n): n is string => typeof n === 'string');
    return {
      ok: true,
      status: 'online',
      discoveredTools,
      message: discoveredTools.length ? `在线 · 发现 ${discoveredTools.length} 个工具` : '在线',
    };
  } catch {
    return { ok: false, status: 'offline', discoveredTools: [], message: '无法连接目标 MCP Server' };
  }
}

export async function callMcpTool(
  req: ElectronMcpCallRequest
): Promise<ElectronMcpCallResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.mcpCall(req);
  }
  const start = Date.now();
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (req.authHeader?.trim()) headers.Authorization = req.authHeader.trim();
    const res = await fetch(req.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `hub-call-${Date.now()}`,
        method: 'tools/call',
        params: { name: req.toolName, arguments: req.args ?? {} },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // keep raw
    }
    return res.ok
      ? { ok: true, durationMs: Date.now() - start, result: parsed }
      : { ok: false, durationMs: Date.now() - start, error: `HTTP ${res.status}`, result: parsed };
  } catch (err) {
    return { ok: false, durationMs: Date.now() - start, error: err instanceof Error ? err.message : 'MCP 调用失败' };
  }
}

export async function runLocalCli(req: ElectronCliRunRequest): Promise<ElectronCliRunResponse> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.cliRun(req);
  }
  return {
    ok: false,
    stdout: '',
    stderr: '',
    exitCode: null,
    durationMs: 0,
    error: '仅桌面 EXE 版支持直接运行本机命令',
  };
}

export async function openInTerminal(req: { command?: string; cwd?: string }) {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.cliOpenTerminal(req);
  }
  return { ok: false, error: '仅桌面 EXE 版支持唤起 PowerShell 终端' };
}

export async function listWorkspaceFiles(req: { dirPath?: string; cwd?: string }): Promise<ElectronFsResult> {
  if (isElectronDesktop() && window.electronAPI) return window.electronAPI.fsListDir(req);
  return { ok: false, error: '仅桌面 EXE 版支持读取本地工作区目录' };
}

export async function readWorkspaceFile(req: { filePath: string; cwd?: string }): Promise<ElectronFsResult> {
  if (isElectronDesktop() && window.electronAPI) return window.electronAPI.fsReadFile(req);
  return { ok: false, error: '仅桌面 EXE 版支持读取本地文件' };
}

export async function writeWorkspaceFile(req: {
  filePath: string;
  content: string;
  cwd?: string;
}): Promise<ElectronFsResult> {
  if (isElectronDesktop() && window.electronAPI) return window.electronAPI.fsWriteFile(req);
  return { ok: false, error: '仅桌面 EXE 版支持写入本地文件' };
}

export async function readLocalImageAsDataUrl(req: {
  filePath: string;
  cwd?: string;
}): Promise<{ ok: boolean; dataUrl?: string; mimeType?: string; error?: string }> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.fsReadImageBase64(req);
  }
  return { ok: false, error: '仅桌面 EXE 版支持读取本地生成图片' };
}

export async function syncDesktopPrefs(patch: Partial<ElectronDesktopPrefs>) {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.updateDesktopPrefs(patch);
  }
  return null;
}

export async function openUserDataDirectory() {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.openUserDataDir();
  }
  return { ok: false };
}

export async function pickLocalFolder(): Promise<{ ok: boolean; path?: string; error?: string }> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.pickFolder();
  }
  return { ok: false, error: '网页模式不支持系统目录选择，请在桌面 EXE 中使用或手动输入路径。' };
}

export async function detectLocalEngines(): Promise<DetectedEngines | null> {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.engineDetect();
  }
  return null;
}

export async function fetchAgyModels(): Promise<AgyModelOption[]> {
  if (isElectronDesktop() && window.electronAPI) {
    const res = await window.electronAPI.agyModels();
    return res.ok ? res.models : [];
  }
  return [];
}

export async function fetchAgyUsage(): Promise<AgyUsageItem[]> {
  if (isElectronDesktop() && window.electronAPI) {
    const res = await window.electronAPI.agyUsage();
    return res.ok ? res.items : [];
  }
  return [];
}

export async function runAntigravityOnce(req: {
  prompt: string;
  cwd?: string;
  model?: string;
  permissionMode?: string;
}) {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.agyRunSync(req);
  }
  return { ok: false, durationMs: 0, error: '仅桌面 EXE 版可直接调用本机 Antigravity (agy.exe)' };
}

export function streamAntigravityRun(params: {
  prompt: string;
  cwd?: string;
  model?: string;
  conversationId?: string;
  permissionMode?: string;
  onEvent: (chunk: EngineChunkEvent) => void;
}): () => void {
  if (!isElectronDesktop() || !window.electronAPI) {
    window.setTimeout(() => params.onEvent({ requestId: 'web', type: 'error', error: '仅桌面 EXE 版可直接调用本机 Antigravity (agy.exe)' }), 0);
    return () => {};
  }
  const requestId = createId('agy');
  const api = window.electronAPI;
  const unsub = api.onEngineChunk((chunk) => {
    if (chunk.requestId !== requestId) return;
    params.onEvent(chunk);
    if (chunk.type === 'done' || chunk.type === 'error') {
      unsub();
    }
  });
  void api.agyRunStart({
    requestId,
    prompt: params.prompt,
    cwd: params.cwd,
    model: params.model,
    conversationId: params.conversationId,
    permissionMode: params.permissionMode,
  });
  return () => {
    unsub();
    void api.engineAbort(requestId);
  };
}

export function streamGeminiCliRun(params: {
  prompt: string;
  cwd?: string;
  onEvent: (chunk: EngineChunkEvent) => void;
}): () => void {
  if (!isElectronDesktop() || !window.electronAPI) {
    window.setTimeout(() => params.onEvent({ requestId: 'web', type: 'error', error: '仅桌面 EXE 版可直接调用 Gemini CLI' }), 0);
    return () => {};
  }
  const requestId = createId('gcli');
  const api = window.electronAPI;
  const unsub = api.onEngineChunk((chunk) => {
    if (chunk.requestId !== requestId) return;
    params.onEvent(chunk);
    if (chunk.type === 'done' || chunk.type === 'error') {
      unsub();
    }
  });
  void api.geminiCliRunStart({
    requestId,
    prompt: params.prompt,
    cwd: params.cwd,
  });
  return () => {
    unsub();
    void api.engineAbort(requestId);
  };
}

export async function installGeminiCli() {
  if (isElectronDesktop() && window.electronAPI) {
    return window.electronAPI.geminiCliInstall();
  }
  return { ok: false, path: '', error: '仅桌面 EXE 版支持一键安装 Gemini CLI' };
}
