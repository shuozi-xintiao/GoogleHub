export interface GeminiContentPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  fileData?: { fileUri: string; mimeType?: string };
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

export interface GeminiContent {
  role: 'user' | 'model' | 'function';
  parts: GeminiContentPart[];
}

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'OBJECT';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface ElectronGeminiAgentRequest {
  apiKey: string;
  model: string;
  baseUrl?: string;
  systemInstruction?: string;
  contents: GeminiContent[];
  functionDeclarations?: GeminiFunctionDeclaration[];
  thinkingBudget?: number;
}

export interface ElectronGeminiAgentResponse {
  ok: boolean;
  text: string;
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rawContent?: GeminiContent;
  model?: string;
  durationMs?: number;
  error?: string;
}

export interface ElectronGeminiImageRequest {
  apiKey: string;
  baseUrl?: string;
  prompt: string;
  aspectRatio?: string;
}

export interface ElectronGeminiImageResponse {
  ok: boolean;
  dataUrl?: string;
  mimeType?: string;
  caption?: string;
  model?: string;
  durationMs?: number;
  error?: string;
}

export interface ElectronGeminiYoutubeRequest {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  url: string;
  question: string;
}

export interface ElectronGeminiYoutubeResponse {
  ok: boolean;
  text?: string;
  model?: string;
  durationMs?: number;
  error?: string;
}

export interface ElectronGeminiPingRequest {
  apiKey: string;
  model: string;
  baseUrl?: string;
  ping?: boolean;
  prompt?: string;
}

export interface ElectronGeminiPingResponse {
  ok: boolean;
  text?: string;
  model?: string;
  durationMs?: number;
  error?: string;
}

export interface ElectronMcpHealthRequest {
  endpoint: string;
  authHeader?: string;
  transport?: string;
}

export interface ElectronMcpHealthResponse {
  ok: boolean;
  status: 'online' | 'offline';
  discoveredTools: string[];
  message: string;
}

export interface ElectronMcpCallRequest {
  endpoint: string;
  authHeader?: string;
  toolName: string;
  args?: Record<string, unknown>;
}

export interface ElectronMcpCallResponse {
  ok: boolean;
  result?: unknown;
  durationMs?: number;
  error?: string;
}

export interface ElectronCliRunRequest {
  command: string;
  cwd?: string;
  timeoutMs?: number;
}

export interface ElectronCliRunResponse {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  error?: string;
}

export interface ElectronFsResult {
  ok: boolean;
  path?: string;
  content?: string;
  entries?: Array<{ name: string; isDir: boolean; size: number }>;
  error?: string;
}

export interface DetectedEngines {
  agy: { installed: boolean; path: string; version: string };
  geminiCli: { installed: boolean; path: string };
  gh: { installed: boolean; path: string };
  git: { installed: boolean; path: string };
}

export interface AgyModelOption {
  id: string;
  label: string;
}

export interface AgyUsageItem {
  group: string;
  metric: string;
  remainingPct: number;
  resetAt: string;
}

export interface EngineChunkEvent {
  requestId: string;
  type: 'agy-event' | 'text-delta' | 'raw' | 'error' | 'done';
  event?: {
    event?: string;
    conversation_id?: string;
    step_update?: {
      conversation_id?: string;
      step_index?: number;
      state?: string;
      step_type?: string;
      text_delta?: string;
      duration_seconds?: number;
      tool_name?: string;
      summary?: string;
    };
    result?: {
      conversation_id?: string;
      status?: string;
      response?: string;
      duration_seconds?: number;
    };
  };
  delta?: string;
  text?: string;
  error?: string;
  exitCode?: number | null;
  stderr?: string;
}

export interface ElectronDesktopPrefs {
  minimizeToTray: boolean;
  globalShortcut: string;
  cliWorkingDir: string;
}

export interface ElectronAPI {
  isDesktop: true;
  platform: string;
  appVersion: string;
  windowMinimize: () => Promise<void>;
  windowToggleMaximize: () => Promise<boolean>;
  windowIsMaximized: () => Promise<boolean>;
  windowClose: () => Promise<void>;
  onWindowMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  onNewChat: (cb: () => void) => () => void;
  onOpenPerks: (cb: () => void) => () => void;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  openUserDataDir: () => Promise<{ ok: boolean; path: string }>;
  pickFolder: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  getDesktopPrefs: () => Promise<ElectronDesktopPrefs>;
  updateDesktopPrefs: (
    patch: Partial<ElectronDesktopPrefs>
  ) => Promise<ElectronDesktopPrefs>;
  geminiGenerate: (req: ElectronGeminiPingRequest) => Promise<ElectronGeminiPingResponse>;
  geminiAgentTurn: (req: ElectronGeminiAgentRequest) => Promise<ElectronGeminiAgentResponse>;
  geminiGenerateImage: (req: ElectronGeminiImageRequest) => Promise<ElectronGeminiImageResponse>;
  geminiAnalyzeYoutube: (req: ElectronGeminiYoutubeRequest) => Promise<ElectronGeminiYoutubeResponse>;
  mcpHealth: (req: ElectronMcpHealthRequest) => Promise<ElectronMcpHealthResponse>;
  mcpCall: (req: ElectronMcpCallRequest) => Promise<ElectronMcpCallResponse>;
  cliRun: (req: ElectronCliRunRequest) => Promise<ElectronCliRunResponse>;
  cliOpenTerminal: (req: {
    command?: string;
    cwd?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  fsListDir: (req: { dirPath?: string; cwd?: string }) => Promise<ElectronFsResult>;
  fsReadFile: (req: { filePath: string; cwd?: string }) => Promise<ElectronFsResult>;
  fsWriteFile: (req: {
    filePath: string;
    content: string;
    cwd?: string;
  }) => Promise<ElectronFsResult>;
  fsReadImageBase64: (req: {
    filePath: string;
    cwd?: string;
  }) => Promise<{ ok: boolean; dataUrl?: string; mimeType?: string; error?: string }>;
  engineDetect: () => Promise<DetectedEngines>;
  engineAbort: (requestId: string) => Promise<void>;
  onEngineChunk: (cb: (chunk: EngineChunkEvent) => void) => () => void;
  agyModels: () => Promise<{ ok: boolean; models: AgyModelOption[]; error?: string }>;
  agyUsage: () => Promise<{ ok: boolean; items: AgyUsageItem[]; error?: string }>;
  agyRunStart: (req: {
    requestId: string;
    prompt: string;
    cwd?: string;
    model?: string;
    conversationId?: string;
    permissionMode?: string;
  }) => Promise<void>;
  agyRunSync: (req: {
    prompt: string;
    cwd?: string;
    model?: string;
    permissionMode?: string;
  }) => Promise<{
    ok: boolean;
    response?: string;
    conversationId?: string;
    durationMs: number;
    error?: string;
  }>;
  geminiCliRunStart: (req: {
    requestId: string;
    prompt: string;
    cwd?: string;
  }) => Promise<void>;
  geminiCliInstall: () => Promise<{ ok: boolean; path: string; error?: string }>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
