const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  platform: process.platform,
  appVersion: '1.6.0',

  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  windowIsMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  onWindowMaximizeChange: (cb) => subscribe('window:maximize-changed', cb),
  onNewChat: (cb) => subscribe('hub:new-chat', cb),
  onOpenPerks: (cb) => subscribe('hub:open-perks', cb),

  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  openUserDataDir: () => ipcRenderer.invoke('shell:open-user-data'),
  pickFolder: () => ipcRenderer.invoke('dialog:pick-folder'),

  getDesktopPrefs: () => ipcRenderer.invoke('desktop:get-prefs'),
  updateDesktopPrefs: (patch) => ipcRenderer.invoke('desktop:update-prefs', patch),

  geminiModels: (req) => ipcRenderer.invoke('gemini:models', req),
  geminiGenerate: (req) => ipcRenderer.invoke('gemini:generate', req),
  geminiAgentTurn: (req) => ipcRenderer.invoke('gemini:agent-turn', req),
  geminiGenerateImage: (req) => ipcRenderer.invoke('gemini:generate-image', req),
  geminiAnalyzeYoutube: (req) => ipcRenderer.invoke('gemini:analyze-youtube', req),

  mcpHealth: (req) => ipcRenderer.invoke('mcp:health', req),
  mcpCall: (req) => ipcRenderer.invoke('mcp:call', req),

  cliRun: (req) => ipcRenderer.invoke('cli:run', req),
  cliOpenTerminal: (req) => ipcRenderer.invoke('cli:open-terminal', req),

  watchWorkspace: (req) => ipcRenderer.invoke('workspace:watch', req),
  finishWorkspace: (req) => ipcRenderer.invoke('workspace:finish', req),
  onWorkspaceSource: (cb) => subscribe('workspace:source', cb),
  previewProject: (req) => ipcRenderer.invoke('workspace:preview', req),
  stopPreview: () => ipcRenderer.invoke('workspace:preview-stop'),
  fsListDir: (req) => ipcRenderer.invoke('fs:list-dir', req),
  fsReadFile: (req) => ipcRenderer.invoke('fs:read-file', req),
  fsWriteFile: (req) => ipcRenderer.invoke('fs:write-file', req),
  fsReadImageBase64: (req) => ipcRenderer.invoke('fs:read-image-base64', req),

  googleConnection: (action, service) => ipcRenderer.invoke('google:connection', action, service),
  googleExecute: (req) => ipcRenderer.invoke('google:execute', req),
  engineDetect: () => ipcRenderer.invoke('engine:detect'),
  engineAbort: (requestId) => ipcRenderer.invoke('engine:abort', requestId),
  onEngineChunk: (cb) => subscribe('engine:chunk', cb),
  agyModels: () => ipcRenderer.invoke('agy:models'),
  agyUsage: () => ipcRenderer.invoke('agy:usage'),
  agyRunStart: (req) => ipcRenderer.invoke('agy:run-start', req),
  agyRunSync: (req) => ipcRenderer.invoke('agy:run-sync', req),
  geminiCliRunStart: (req) => ipcRenderer.invoke('gemini-cli:run-start', req),
  geminiCliInstall: () => ipcRenderer.invoke('gemini-cli:install'),
});
