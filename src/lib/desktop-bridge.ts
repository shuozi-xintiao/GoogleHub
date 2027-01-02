import type {
  AgyModelOption,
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
  ElectronAPI,
} from '@/types/electron';
import * as gemini from '../../shared/gemini.cjs';
import * as mcp from '../../shared/mcp.cjs';
import { createId, isSafeHttpUrl } from '@/lib/utils';

export function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isDesktop);
}

export function getDesktopInfo(): { isDesktop: boolean; platform: string; appVersion: string } {
  const api = desktopApi();
  if (api) {
    return {
      isDesktop: true,
      platform: api.platform,
      appVersion: api.appVersion,
    };
  }
  return { isDesktop: false, platform: 'web', appVersion: '1.0.0' };
}

export async function openExternalUrl(url: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSafeHttpUrl(url)) {
    return { ok: false, error: '仅支持打开 http:// 或 https:// 链接' };
  }
  const api = desktopApi();
  if (api) {
    return api.openExternal(url);
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return { ok: true };
}

function desktopApi() {
  return isElectronDesktop() ? window.electronAPI : undefined;
}

export function listGeminiModels(req: { apiKey: string; baseUrl: string }) {
  return desktopApi()?.geminiModels(req) ?? gemini.geminiModels(req);
}

export function callGemini(req: ElectronGeminiPingRequest): Promise<ElectronGeminiPingResponse> {
  return desktopApi()?.geminiGenerate(req) ?? gemini.geminiGenerate(req);
}

export async function runGeminiAgentTurn(
  req: ElectronGeminiAgentRequest,
  signal?: AbortSignal,
  onText?: (text: string) => void
): Promise<ElectronGeminiAgentResponse> {
  signal?.throwIfAborted();
  const api = desktopApi();
  if (!api) return gemini.geminiAgentTurn(req, signal, onText);
  if (!signal) return api.geminiAgentTurn(req);

  const requestId = createId('api');
  let content = '';
  const unsubscribe = onText && api.onEngineChunk(chunk => {
    if (chunk.requestId === requestId && chunk.type === 'text-delta' && chunk.delta) {
      content += chunk.delta;
      onText(content);
    }
  });
  const abort = () => { void api.engineAbort(requestId).catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    return await api.geminiAgentTurn({ ...req, requestId, stream: !!onText });
  } finally {
    unsubscribe?.();
    signal.removeEventListener('abort', abort);
  }
}

export function generateNanoBananaImage(
  req: ElectronGeminiImageRequest
): Promise<ElectronGeminiImageResponse> {
  return desktopApi()?.geminiGenerateImage(req) ?? gemini.geminiGenerateImage(req);
}

export function analyzeYoutubeWithGemini(
  req: ElectronGeminiYoutubeRequest
): Promise<ElectronGeminiYoutubeResponse> {
  return desktopApi()?.geminiAnalyzeYoutube(req) ?? gemini.geminiAnalyzeYoutube(req);
}

export function checkMcpHealth(req: ElectronMcpHealthRequest): Promise<ElectronMcpHealthResponse> {
  return desktopApi()?.mcpHealth(req) ?? mcp.mcpHealth(req);
}

export function callMcpTool(req: ElectronMcpCallRequest): Promise<ElectronMcpCallResponse> {
  return desktopApi()?.mcpCall(req) ?? mcp.mcpCall(req);
}

export async function runLocalCli(req: ElectronCliRunRequest): Promise<ElectronCliRunResponse> {
  const api = desktopApi();
  if (api) {
    return api.cliRun(req);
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
  const api = desktopApi();
  if (api) {
    return api.cliOpenTerminal(req);
  }
  return { ok: false, error: '仅桌面 EXE 版支持唤起 PowerShell 终端' };
}

export async function listWorkspaceFiles(req: { editor?: boolean; dirPath?: string; cwd?: string }): Promise<ElectronFsResult> {
  const api = desktopApi();
  if (api) return api.fsListDir(req);
  return { ok: false, error: '仅桌面 EXE 版支持读取本地工作区目录' };
}

export async function readWorkspaceFile(req: { editor?: boolean; filePath: string; cwd?: string }): Promise<ElectronFsResult> {
  const api = desktopApi();
  if (api) return api.fsReadFile(req);
  return { ok: false, error: '仅桌面 EXE 版支持读取本地文件' };
}

export async function writeWorkspaceFile(req: {
  original?: string;
  filePath: string;
  content: string;
  cwd?: string;
}): Promise<ElectronFsResult> {
  const api = desktopApi();
  if (api) return api.fsWriteFile(req);
  return { ok: false, error: '仅桌面 EXE 版支持写入本地文件' };
}

export async function readLocalImageAsDataUrl(req: {
  filePath: string;
  cwd?: string;
}): Promise<{ ok: boolean; dataUrl?: string; mimeType?: string; error?: string }> {
  const api = desktopApi();
  if (api) {
    return api.fsReadImageBase64(req);
  }
  return { ok: false, error: '仅桌面 EXE 版支持读取本地生成图片' };
}

export async function syncDesktopPrefs(patch: Partial<ElectronDesktopPrefs>) {
  const api = desktopApi();
  if (api) {
    return api.updateDesktopPrefs(patch);
  }
  return null;
}

export async function openUserDataDirectory() {
  const api = desktopApi();
  if (api) {
    return api.openUserDataDir();
  }
  return { ok: false };
}

export async function pickLocalFolder(): Promise<{ ok: boolean; path?: string; error?: string }> {
  const api = desktopApi();
  if (api) {
    return api.pickFolder();
  }
  return { ok: false, error: '网页模式不支持系统目录选择，请在桌面 EXE 中使用或手动输入路径。' };
}

export async function detectLocalEngines(): Promise<DetectedEngines | null> {
  const api = desktopApi();
  if (api) {
    return api.engineDetect();
  }
  return null;
}

export async function fetchAgyModels(): Promise<AgyModelOption[]> {
  const api = desktopApi();
  if (api) {
    const res = await api.agyModels();
    return res.ok ? res.models : [];
  }
  return [];
}

export async function runAntigravityOnce(req: {
  prompt: string;
  cwd?: string;
  model?: string;
  permissionMode?: string;
}) {
  const api = desktopApi();
  if (api) {
    return api.agyRunSync(req);
  }
  return { ok: false, durationMs: 0, error: '仅桌面 EXE 版可直接调用本机 Antigravity (agy.exe)' };
}

type LocalRequest = Omit<Parameters<ElectronAPI['agyRunStart']>[0], 'requestId'>;

export async function streamLocalEngine(
  engine: 'antigravity' | 'gemini-cli',
  request: LocalRequest,
  signal: AbortSignal,
  onChunk: (chunk: EngineChunkEvent) => void
): Promise<EngineChunkEvent> {
  signal.throwIfAborted();
  const api = desktopApi();
  if (!api) throw new Error('仅桌面版支持调用本地引擎');

  const requestId = createId(engine);
  const abort = () => { void api.engineAbort(requestId).catch(() => {}); };
  let unsubscribe: (() => void) | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await new Promise<EngineChunkEvent>((resolve, reject) => {
      onAbort = () => {
        abort();
        reject(signal.reason);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      unsubscribe = api.onEngineChunk((chunk) => {
        if (chunk.requestId !== requestId || signal.aborted) return;
        if (chunk.type === 'done') return resolve(chunk);
        if (chunk.type === 'error') return reject(new Error(chunk.error || '引擎执行失败'));
        try {
          onChunk(chunk);
        } catch (error) {
          abort();
          reject(error);
        }
      });
      const start = engine === 'antigravity'
        ? api.agyRunStart({ ...request, requestId })
        : api.geminiCliRunStart({ requestId, prompt: request.prompt, cwd: request.cwd });
      void start.catch(reject);
    });
  } finally {
    unsubscribe?.();
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }
}

export async function installGeminiCli() {
  const api = desktopApi();
  if (api) {
    return api.geminiCliInstall();
  }
  return { ok: false, path: '', error: '仅桌面 EXE 版支持一键安装 Gemini CLI' };
}
