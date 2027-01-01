const {
  app,
  BrowserWindow,
  dialog,
  Menu,
  Tray,
  globalShortcut,
  ipcMain,
  net,
  protocol,
  shell,
  nativeImage,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');

const APP_SCHEME = 'app';
const APP_HOST = 'hub';
const OUT_DIR = path.join(__dirname, '..', 'out');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.ico');
const ICON_PNG_PATH = path.join(__dirname, '..', 'build', 'icon.png');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;
let tray = null;
let isQuitting = false;
const activeEngineProcs = new Map();

function findExecutable(name, fallbacks = []) {
  for (const candidate of fallbacks) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const full = path.join(dir, `${name}${ext}`);
      if (fs.existsSync(full)) return full;
    }
  }
  return null;
}

function getAgyPath() {
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || '';
  if (process.platform === 'win32') {
    return findExecutable('agy', [path.join(localAppData, 'agy', 'bin', 'agy.exe')]);
  }
  return findExecutable('agy', [
    path.join(home, '.local', 'bin', 'agy'),
    path.join(home, '.agy', 'bin', 'agy'),
    '/opt/homebrew/bin/agy',
    '/usr/local/bin/agy',
  ]);
}

function getGeminiCliPath() {
  const home = os.homedir();
  const appData = process.env.APPDATA || '';
  if (process.platform === 'win32') {
    return findExecutable('gemini', [
      path.join(appData, 'npm', 'gemini.cmd'),
      path.join(appData, 'npm', 'gemini'),
    ]);
  }
  return findExecutable('gemini', [
    path.join(home, '.npm-global', 'bin', 'gemini'),
    path.join(home, '.local', 'bin', 'gemini'),
    '/opt/homebrew/bin/gemini',
    '/usr/local/bin/gemini',
  ]);
}

function execCapture(exe, args, options = {}) {
  const timeoutMs = options.timeoutMs || 15000;
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let child;
    try {
      child = spawn(exe, args, {
        cwd: options.cwd,
        windowsHide: true,
        shell: options.shell || false,
      });
    } catch (err) {
      resolve({ ok: false, stdout: '', stderr: err?.message || String(err), exitCode: null });
      return;
    }
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill(); } catch {}
      resolve({ ok: false, stdout, stderr: stderr || 'timeout', exitCode: null });
    }, timeoutMs);
    child.stdout?.on('data', (c) => { stdout += c.toString('utf8'); });
    child.stderr?.on('data', (c) => { stderr += c.toString('utf8'); });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, stdout, stderr: err.message, exitCode: null });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: code === 0, stdout, stderr, exitCode: code });
    });
  });
}

function getPrefsPath() {
  return path.join(app.getPath('userData'), 'desktop-prefs.json');
}

function loadPrefs() {
  const defaults = {
    minimizeToTray: true,
    globalShortcut: 'Alt+Shift+G',
    cliWorkingDir: '',
  };
  try {
    const raw = fs.readFileSync(getPrefsPath(), 'utf-8');
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getPrefsPath(), JSON.stringify(prefs, null, 2), 'utf-8');
  } catch {
    // ignore write error
  }
}

let desktopPrefs = {
  minimizeToTray: true,
  globalShortcut: 'Alt+Shift+G',
  cliWorkingDir: '',
};

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(String(raw));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeBase(baseUrl) {
  return String(baseUrl || 'https://generativelanguage.googleapis.com')
    .trim()
    .replace(/\/+$/, '');
}

function resolveWorkspaceRoot(cwd) {
  if (cwd && fs.existsSync(String(cwd))) {
    return path.resolve(String(cwd));
  }
  if (desktopPrefs.cliWorkingDir && fs.existsSync(desktopPrefs.cliWorkingDir)) {
    return path.resolve(desktopPrefs.cliWorkingDir);
  }
  return path.resolve(os.homedir());
}

function resolveSafeWorkspacePath(root, relPath) {
  const resolved = path.resolve(root, String(relPath || '.'));
  const rel = path.relative(root, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return resolved;
}

function resolveOutFile(urlStr) {
  const parsed = new URL(urlStr);
  let reqPath = decodeURIComponent(parsed.pathname || '/');
  if (reqPath.endsWith('/')) reqPath += 'index.html';
  const normalized = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let candidate = path.join(OUT_DIR, normalized);

  if (!candidate.startsWith(OUT_DIR)) {
    return path.join(OUT_DIR, 'index.html');
  }
  if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
    candidate = path.join(candidate, 'index.html');
  } else if (!fs.existsSync(candidate) && !path.extname(candidate)) {
    const withIndex = path.join(candidate, 'index.html');
    const withHtml = `${candidate}.html`;
    if (fs.existsSync(withIndex)) candidate = withIndex;
    else if (fs.existsSync(withHtml)) candidate = withHtml;
  }
  if (!fs.existsSync(candidate)) {
    return path.join(OUT_DIR, 'index.html');
  }
  return candidate;
}

function createWindow() {
  const icon = fs.existsSync(ICON_PATH)
    ? ICON_PATH
    : fs.existsSync(ICON_PNG_PATH)
      ? ICON_PNG_PATH
      : undefined;

  const isMac = process.platform === 'darwin';
  const windowOptions = {
    width: 1380,
    height: 860,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#1f1e1d',
    title: 'GoogleHub',
    icon,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  };

  if (isMac) {
    windowOptions.titleBarStyle = 'hiddenInset';
    windowOptions.trafficLightPosition = { x: 14, y: 12 };
  } else {
    windowOptions.frame = false;
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximize-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximize-changed', false);
  });
  mainWindow.on('close', (event) => {
    if (!isQuitting && desktopPrefs.minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/`);
  }
}

function toggleWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
}

function createTray() {
  const iconFile = fs.existsSync(ICON_PNG_PATH) ? ICON_PNG_PATH : ICON_PATH;
  const traySize = process.platform === 'darwin' ? 18 : process.platform === 'linux' ? 22 : 16;
  const img = fs.existsSync(iconFile)
    ? nativeImage.createFromPath(iconFile).resize({ width: traySize, height: traySize })
    : nativeImage.createEmpty();
  tray = new Tray(img);
  tray.setToolTip('GoogleHub');

  const menu = Menu.buildFromTemplate([
    { label: '显示 / 隐藏主窗口', click: () => toggleWindow() },
    { type: 'separator' },
    {
      label: '新建对话',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
        mainWindow?.webContents.send('hub:new-chat');
      },
    },
    {
      label: '权益全景',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
        mainWindow?.webContents.send('hub:open-perks');
      },
    },
    { type: 'separator' },
    {
      label: '退出 GoogleHub',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

function registerGlobalShortcut() {
  try {
    globalShortcut.unregisterAll();
    globalShortcut.register(desktopPrefs.globalShortcut || 'Alt+Shift+G', () => toggleWindow());
  } catch {
    // ignore if occupied by OS
  }
}

function setupIpcHandlers() {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);
  ipcMain.handle('window:close', () => mainWindow?.close());

  ipcMain.handle('shell:open-external', async (_event, url) => {
    if (!isSafeHttpUrl(url)) return { ok: false, error: '仅支持打开 http:// 或 https:// 链接' };
    try {
      await shell.openExternal(String(url));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || '打开链接失败' };
    }
  });

  ipcMain.handle('dialog:pick-folder', async () => {
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: '选择本地工作区目录',
        properties: ['openDirectory'],
      });
      if (res.canceled || !res.filePaths?.length) {
        return { ok: false };
      }
      return { ok: true, path: res.filePaths[0] };
    } catch (err) {
      return { ok: false, error: err?.message || '打开目录选择器失败' };
    }
  });

  ipcMain.handle('shell:open-user-data', async () => {
    const dir = app.getPath('userData');
    await shell.openPath(dir);
    return { ok: true, path: dir };
  });

  ipcMain.handle('desktop:get-prefs', () => desktopPrefs);
  ipcMain.handle('desktop:update-prefs', (_event, patch) => {
    desktopPrefs = { ...desktopPrefs, ...(patch || {}) };
    savePrefs(desktopPrefs);
    if (patch && patch.globalShortcut) registerGlobalShortcut();
    return desktopPrefs;
  });

  // Simple ping / single turn Gemini generation
  ipcMain.handle('gemini:generate', async (_event, req) => {
    const start = Date.now();
    const apiKey = String(req?.apiKey || '').trim();
    const model = String(req?.model || 'gemini-2.5-pro').trim().replace(/^models\//, '');
    const base = normalizeBase(req?.baseUrl);

    if (!apiKey) return { ok: false, error: '缺少 Gemini API Key' };
    if (!isSafeHttpUrl(base)) return { ok: false, error: 'Base URL 非法' };

    try {
      const endpoint = `${base}/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: req?.ping ? '请仅回复 OK' : String(req?.prompt || '') }] }],
        }),
        signal: AbortSignal.timeout(req?.ping ? 12000 : 60000),
      });
      const data = await res.json().catch(() => ({}));
      const durationMs = Date.now() - start;
      if (!res.ok) {
        return {
          ok: false,
          model,
          durationMs,
          error: data?.error?.message || `Gemini API 返回状态 ${res.status}`,
        };
      }
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts.map((p) => p?.text || '').filter(Boolean).join('\n').trim();
      return { ok: true, model, durationMs, text: text || '(模型未返回文本)' };
    } catch (err) {
      return {
        ok: false,
        model,
        durationMs: Date.now() - start,
        error: err?.name === 'TimeoutError' ? '请求 Gemini API 超时' : err?.message || '调用失败',
      };
    }
  });

  // Agent turn with official Function Calling
  ipcMain.handle('gemini:agent-turn', async (_event, req) => {
    const start = Date.now();
    const apiKey = String(req?.apiKey || '').trim();
    const model = String(req?.model || 'gemini-2.5-pro').trim().replace(/^models\//, '');
    const base = normalizeBase(req?.baseUrl);

    if (!apiKey) return { ok: false, text: '', functionCalls: [], error: '缺少 Gemini API Key' };
    if (!isSafeHttpUrl(base)) return { ok: false, text: '', functionCalls: [], error: 'Base URL 非法' };

    const body = { contents: Array.isArray(req?.contents) ? req.contents : [] };
    if (req?.systemInstruction && String(req.systemInstruction).trim()) {
      body.systemInstruction = { parts: [{ text: String(req.systemInstruction).trim() }] };
    }
    if (Array.isArray(req?.functionDeclarations) && req.functionDeclarations.length > 0) {
      body.tools = [{ functionDeclarations: req.functionDeclarations }];
    }
    if (typeof req?.thinkingBudget === 'number' && model.startsWith('gemini-2.5')) {
      body.generationConfig = { thinkingConfig: { thinkingBudget: Number(req.thinkingBudget) } };
    }

    try {
      const endpoint = `${base}/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(90000),
      });
      const data = await res.json().catch(() => ({}));
      const durationMs = Date.now() - start;

      if (!res.ok) {
        return {
          ok: false,
          text: '',
          functionCalls: [],
          model,
          durationMs,
          error: data?.error?.message || `Gemini API 返回异常 (${res.status})`,
        };
      }

      const rawContent = data?.candidates?.[0]?.content || { role: 'model', parts: [] };
      const parts = Array.isArray(rawContent.parts) ? rawContent.parts : [];
      const text = parts
        .filter((p) => typeof p?.text === 'string')
        .map((p) => p.text)
        .join('\n')
        .trim();
      const functionCalls = parts
        .filter((p) => p?.functionCall?.name)
        .map((p) => ({
          name: String(p.functionCall.name),
          args: p.functionCall.args && typeof p.functionCall.args === 'object' ? p.functionCall.args : {},
        }));

      return { ok: true, text, functionCalls, rawContent, model, durationMs };
    } catch (err) {
      return {
        ok: false,
        text: '',
        functionCalls: [],
        model,
        durationMs: Date.now() - start,
        error: err?.name === 'TimeoutError' ? 'Agent 推理请求超时' : err?.message || 'Agent 请求失败',
      };
    }
  });

  // Official Nano Banana / Gemini Image Generation
  ipcMain.handle('gemini:generate-image', async (_event, req) => {
    const start = Date.now();
    const apiKey = String(req?.apiKey || '').trim();
    const base = normalizeBase(req?.baseUrl);
    const prompt = String(req?.prompt || '').trim();

    if (!apiKey) return { ok: false, error: '缺少 Gemini API Key' };
    if (!prompt) return { ok: false, error: '生图描述不能为空' };
    if (!isSafeHttpUrl(base)) return { ok: false, error: 'Base URL 非法' };

    const models = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'];
    let lastError = '未返回图片数据';

    for (const model of models) {
      try {
        const endpoint = `${base}/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const finalPrompt = req?.aspectRatio ? `${prompt}\nAspect ratio: ${req.aspectRatio}` : prompt;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: finalPrompt }] }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
          }),
          signal: AbortSignal.timeout(90000),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          lastError = data?.error?.message || `生图模型 ${model} 返回 HTTP ${res.status}`;
          continue;
        }
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p?.inlineData?.data);
        const caption = parts
          .filter((p) => typeof p?.text === 'string')
          .map((p) => p.text)
          .join('\n')
          .trim();

        if (imgPart?.inlineData?.data) {
          const mimeType = imgPart.inlineData.mimeType || 'image/png';
          return {
            ok: true,
            dataUrl: `data:${mimeType};base64,${imgPart.inlineData.data}`,
            mimeType,
            caption,
            model,
            durationMs: Date.now() - start,
          };
        }
        lastError = caption || `模型 ${model} 未生成图片字节`;
      } catch (err) {
        lastError = err?.message || '生图请求异常';
      }
    }

    return { ok: false, durationMs: Date.now() - start, error: lastError };
  });

  // Official Gemini native YouTube URL understanding
  ipcMain.handle('gemini:analyze-youtube', async (_event, req) => {
    const start = Date.now();
    const apiKey = String(req?.apiKey || '').trim();
    const base = normalizeBase(req?.baseUrl);
    const model = String(req?.model || 'gemini-2.5-flash').trim().replace(/^models\//, '');
    const url = String(req?.url || '').trim();
    const question = String(req?.question || '请总结这个视频的核心内容、关键时间点与可落地要点。').trim();

    if (!apiKey) return { ok: false, error: '缺少 Gemini API Key' };
    if (!isSafeHttpUrl(url)) return { ok: false, error: 'YouTube 链接无效' };
    if (!isSafeHttpUrl(base)) return { ok: false, error: 'Base URL 非法' };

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
              parts: [
                { fileData: { fileUri: url, mimeType: 'video/mp4' } },
                { text: question },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(90000),
      });
      const data = await res.json().catch(() => ({}));
      const durationMs = Date.now() - start;
      if (!res.ok) {
        return {
          ok: false,
          model,
          durationMs,
          error: data?.error?.message || `YouTube 解析失败 (HTTP ${res.status})`,
        };
      }
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts.map((p) => p?.text || '').filter(Boolean).join('\n').trim();
      return { ok: true, text: text || '(未返回视频分析内容)', model, durationMs };
    } catch (err) {
      return {
        ok: false,
        model,
        durationMs: Date.now() - start,
        error: err?.name === 'TimeoutError' ? '视频解析超时' : err?.message || '视频解析失败',
      };
    }
  });

  // MCP Health
  ipcMain.handle('mcp:health', async (_event, req) => {
    const endpoint = String(req?.endpoint || '').trim();
    if (!isSafeHttpUrl(endpoint)) {
      return {
        ok: false,
        status: 'offline',
        discoveredTools: [],
        message: 'MCP Endpoint 必须为合法的 http:// 或 https:// 地址。',
      };
    }
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (req?.authHeader && String(req.authHeader).trim()) {
      headers.Authorization = String(req.authHeader).trim();
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'hub-health-check',
          method: 'tools/list',
          params: {},
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        return {
          ok: false,
          status: 'offline',
          discoveredTools: [],
          message: `目标可达但返回 HTTP ${res.status}`,
        };
      }
      const discoveredTools = [];
      const data = await res.json().catch(() => null);
      const list = data?.result?.tools;
      if (Array.isArray(list)) {
        for (const t of list) {
          if (typeof t?.name === 'string') discoveredTools.push(t.name);
        }
      }
      return {
        ok: true,
        status: 'online',
        discoveredTools,
        message:
          discoveredTools.length > 0
            ? `连接成功，发现 ${discoveredTools.length} 个 MCP 工具。`
            : '连接成功（服务在线）。',
      };
    } catch {
      return {
        ok: false,
        status: 'offline',
        discoveredTools: [],
        message: '无法连接目标 MCP Server，请确认本地服务已启动。',
      };
    }
  });

  // MCP Call
  ipcMain.handle('mcp:call', async (_event, req) => {
    const start = Date.now();
    const endpoint = String(req?.endpoint || '').trim();
    const toolName = String(req?.toolName || '').trim();
    if (!isSafeHttpUrl(endpoint)) return { ok: false, error: 'MCP Endpoint 非法' };
    if (!toolName) return { ok: false, error: '缺少 toolName 参数' };

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (req?.authHeader && String(req.authHeader).trim()) {
      headers.Authorization = String(req.authHeader).trim();
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: `hub-call-${Date.now()}`,
          method: 'tools/call',
          params: { name: toolName, arguments: req?.args || {} },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const durationMs = Date.now() - start;
      const rawText = await res.text();
      let parsed = rawText;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        // keep text
      }
      if (!res.ok) {
        return { ok: false, durationMs, error: `MCP Server 返回 HTTP ${res.status}`, result: parsed };
      }
      return { ok: true, durationMs, result: parsed };
    } catch (err) {
      return {
        ok: false,
        durationMs: Date.now() - start,
        error: err?.name === 'TimeoutError' ? 'MCP 调用超时' : err?.message || 'MCP 调用失败',
      };
    }
  });

  // Local CLI
  ipcMain.handle('cli:run', (_event, req) => {
    const start = Date.now();
    const command = String(req?.command || '').trim();
    const cwd = resolveWorkspaceRoot(req?.cwd);
    const timeoutMs = Number(req?.timeoutMs) || 45000;

    if (!command) {
      return Promise.resolve({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        durationMs: 0,
        error: '命令不能为空',
      });
    }

    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      const child =
        process.platform === 'win32'
          ? spawn('powershell.exe', ['-NoProfile', '-Command', command], {
              cwd,
              windowsHide: true,
            })
          : spawn(
              process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash'),
              ['-lc', command],
              { cwd }
            );

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill();
        } catch {
          // ignore
        }
        resolve({
          ok: false,
          stdout,
          stderr,
          exitCode: null,
          durationMs: Date.now() - start,
          error: '命令执行超时',
        });
      }, timeoutMs);

      child.stdout?.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr?.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });
      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: false,
          stdout,
          stderr,
          exitCode: null,
          durationMs: Date.now() - start,
          error: err.message,
        });
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: code === 0,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: code,
          durationMs: Date.now() - start,
          error: code === 0 ? undefined : `退出码 ${code}`,
        });
      });
    });
  });

  ipcMain.handle('cli:open-terminal', (_event, req) => {
    try {
      const cwd = resolveWorkspaceRoot(req?.cwd);
      const command = String(req?.command || '').trim();
      if (process.platform === 'win32') {
        const args = command
          ? ['/c', 'start', 'powershell.exe', '-NoExit', '-Command', command]
          : ['/c', 'start', 'powershell.exe', '-NoExit'];
        const proc = spawn('cmd.exe', args, { cwd, detached: true, stdio: 'ignore' });
        proc.unref();
        return { ok: true };
      }
      if (process.platform === 'darwin') {
        const proc = spawn('open', ['-a', 'Terminal', cwd], { detached: true, stdio: 'ignore' });
        proc.unref();
        return { ok: true };
      }
      const linuxTerms = [
        { bin: 'x-terminal-emulator', args: ['--working-directory', cwd] },
        { bin: 'gnome-terminal', args: ['--working-directory', cwd] },
        { bin: 'konsole', args: ['--workdir', cwd] },
      ];
      for (const term of linuxTerms) {
        const exe = findExecutable(term.bin);
        if (exe) {
          const proc = spawn(exe, term.args, { cwd, detached: true, stdio: 'ignore' });
          proc.unref();
          return { ok: true };
        }
      }
      return { ok: false, error: '未检测到可用系统终端' };
    } catch (err) {
      return { ok: false, error: err?.message || '唤起终端失败' };
    }
  });

  // ===== Real Local Engines (Antigravity agy & Gemini CLI) =====
  ipcMain.handle('engine:detect', async () => {
    const agyPath = getAgyPath();
    const geminiPath = getGeminiCliPath();
    const ghPath = findExecutable(
      'gh',
      process.platform === 'win32'
        ? ['C:\\Program Files\\GitHub CLI\\gh.exe']
        : ['/opt/homebrew/bin/gh', '/usr/local/bin/gh']
    );
    const gitPath = findExecutable(
      'git',
      process.platform === 'win32'
        ? ['C:\\Program Files\\Git\\cmd\\git.exe']
        : ['/opt/homebrew/bin/git', '/usr/local/bin/git', '/usr/bin/git']
    );

    let agyVersion = '';
    if (agyPath) {
      const ver = await execCapture(agyPath, ['--version'], { timeoutMs: 8000 });
      agyVersion = (ver.stdout || ver.stderr || '').trim().split(/\r?\n/)[0] || '';
    }

    return {
      agy: { installed: Boolean(agyPath), path: agyPath || '', version: agyVersion },
      geminiCli: { installed: Boolean(geminiPath), path: geminiPath || '' },
      gh: { installed: Boolean(ghPath), path: ghPath || '' },
      git: { installed: Boolean(gitPath), path: gitPath || '' },
    };
  });

  ipcMain.handle('agy:models', async () => {
    const agyPath = getAgyPath();
    if (!agyPath) return { ok: false, models: [], error: '未检测到本机 agy.exe' };
    const res = await execCapture(agyPath, ['models'], { timeoutMs: 15000 });
    const lines = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const models = [];
    for (const line of lines) {
      const parts = line.split('\t');
      if (parts.length >= 2 && parts[0].trim()) {
        models.push({ id: parts[0].trim(), label: parts[1].trim() });
      }
    }
    return { ok: models.length > 0, models, error: models.length > 0 ? undefined : res.stderr.trim() || '未拉取到模型列表' };
  });

  ipcMain.handle('agy:usage', async () => {
    const agyPath = getAgyPath();
    if (!agyPath) return { ok: false, items: [], error: '未检测到本机 agy.exe' };
    const res = await execCapture(agyPath, ['usage'], { timeoutMs: 15000 });
    const lines = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const items = [];
    for (const line of lines) {
      const parts = line.split('\t');
      if (parts.length >= 3) {
        const pctNum = parseInt(String(parts[2]).replace(/[^0-9]/g, ''), 10);
        items.push({
          group: parts[0].trim(),
          metric: parts[1].trim(),
          remainingPct: Number.isNaN(pctNum) ? 0 : pctNum,
          resetAt: (parts[3] || '').trim(),
        });
      }
    }
    return { ok: items.length > 0, items, error: items.length > 0 ? undefined : res.stderr.trim() || '未获取到配额' };
  });

  ipcMain.handle('agy:run-start', (event, req) => {
    const agyPath = getAgyPath();
    const requestId = String(req?.requestId || '');
    const sender = event.sender;
    const emit = (payload) => {
      if (!sender.isDestroyed()) sender.send('engine:chunk', { requestId, ...payload });
    };

    if (!agyPath) {
      emit({ type: 'error', error: '未检测到本机 Antigravity (agy.exe)' });
      return;
    }

    const prompt = String(req?.prompt || '').trim();
    if (!prompt) {
      emit({ type: 'error', error: '指令不能为空' });
      return;
    }

    const cwd = resolveWorkspaceRoot(req?.cwd);
    const permMode = String(req?.permissionMode || 'standard');
    const modeFlag = permMode === 'readonly' ? 'plan' : permMode === 'full' ? 'auto' : 'accept-edits';
    const args = ['-p', prompt, '--output-format', 'stream-json', '--mode', modeFlag];

    if (req?.model && String(req.model).trim()) {
      args.push('--model', String(req.model).trim());
    }
    if (req?.conversationId && String(req.conversationId).trim()) {
      args.push('--conversation', String(req.conversationId).trim());
    }
    if (permMode === 'full') {
      args.push('--dangerously-skip-permissions');
    }

    let child;
    try {
      child = spawn(agyPath, args, { cwd, windowsHide: true });
    } catch (err) {
      emit({ type: 'error', error: err?.message || '启动 agy.exe 失败' });
      return;
    }
    activeEngineProcs.set(requestId, child);

    let buffer = '';
    let stderrBuf = '';
    child.stdout?.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        try {
          const parsed = JSON.parse(line);
          emit({ type: 'agy-event', event: parsed });
        } catch {
          emit({ type: 'raw', text: line });
        }
      }
    });
    child.stderr?.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      activeEngineProcs.delete(requestId);
      emit({ type: 'error', error: err?.message || 'agy.exe 执行出错' });
    });
    child.on('close', (code) => {
      activeEngineProcs.delete(requestId);
      if (buffer.trim()) {
        try {
          emit({ type: 'agy-event', event: JSON.parse(buffer.trim()) });
        } catch {
          emit({ type: 'raw', text: buffer.trim() });
        }
      }
      emit({ type: 'done', exitCode: code, stderr: stderrBuf.trim() });
    });
  });

  ipcMain.handle('agy:run-sync', async (_event, req) => {
    const start = Date.now();
    const agyPath = getAgyPath();
    if (!agyPath) return { ok: false, error: '未检测到本机 Antigravity (agy.exe)', durationMs: 0 };
    const prompt = String(req?.prompt || '').trim();
    if (!prompt) return { ok: false, error: '指令不能为空', durationMs: 0 };

    const cwd = resolveWorkspaceRoot(req?.cwd);
    const permMode = String(req?.permissionMode || 'standard');
    const modeFlag = permMode === 'readonly' ? 'plan' : permMode === 'full' ? 'auto' : 'accept-edits';
    const args = ['-p', prompt, '--output-format', 'json', '--mode', modeFlag];
    if (req?.model && String(req.model).trim()) args.push('--model', String(req.model).trim());
    if (permMode === 'full') args.push('--dangerously-skip-permissions');

    const res = await execCapture(agyPath, args, { cwd, timeoutMs: 180000 });
    const durationMs = Date.now() - start;
    try {
      const parsed = JSON.parse(res.stdout.trim());
      return {
        ok: parsed.status === 'SUCCESS' || res.ok,
        response: parsed.response || '',
        conversationId: parsed.conversation_id || '',
        durationMs,
        error: parsed.status && parsed.status !== 'SUCCESS' ? String(parsed.status) : undefined,
      };
    } catch {
      return {
        ok: res.ok,
        response: res.stdout.trim() || res.stderr.trim(),
        durationMs,
        error: res.ok ? undefined : res.stderr.trim() || `退出码 ${res.exitCode}`,
      };
    }
  });

  ipcMain.handle('gemini-cli:run-start', (event, req) => {
    const requestId = String(req?.requestId || '');
    const sender = event.sender;
    const emit = (payload) => {
      if (!sender.isDestroyed()) sender.send('engine:chunk', { requestId, ...payload });
    };

    const prompt = String(req?.prompt || '').trim();
    if (!prompt) {
      emit({ type: 'error', error: '指令不能为空' });
      return;
    }

    const cwd = resolveWorkspaceRoot(req?.cwd);
    const geminiPath = getGeminiCliPath();
    const exe = geminiPath || (process.platform === 'win32' ? 'npx.cmd' : 'npx');
    const args = geminiPath
      ? ['-p', prompt]
      : ['--yes', '@google/gemini-cli', '-p', prompt];

    let child;
    try {
      child = spawn(exe, args, { cwd, windowsHide: true });
    } catch (err) {
      emit({ type: 'error', error: err?.message || '启动 Gemini CLI 失败' });
      return;
    }
    activeEngineProcs.set(requestId, child);

    let stderrBuf = '';
    child.stdout?.on('data', (chunk) => {
      emit({ type: 'text-delta', delta: chunk.toString('utf8') });
    });
    child.stderr?.on('data', (chunk) => {
      const txt = chunk.toString('utf8');
      stderrBuf += txt;
    });
    child.on('error', (err) => {
      activeEngineProcs.delete(requestId);
      emit({ type: 'error', error: err?.message || 'Gemini CLI 执行出错' });
    });
    child.on('close', (code) => {
      activeEngineProcs.delete(requestId);
      emit({ type: 'done', exitCode: code, stderr: stderrBuf.trim() });
    });
  });

  ipcMain.handle('gemini-cli:install', async () => {
    const npmExe = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const res = await execCapture(npmExe, ['install', '-g', '@google/gemini-cli'], {
      timeoutMs: 180000,
    });
    const geminiPath = getGeminiCliPath();
    return {
      ok: res.ok && Boolean(geminiPath),
      path: geminiPath || '',
      error: res.ok ? undefined : (res.stderr || res.stdout || '安装失败').trim(),
    };
  });

  ipcMain.handle('engine:abort', (_event, requestId) => {
    const id = String(requestId || '');
    const proc = activeEngineProcs.get(id);
    if (proc) {
      try { proc.kill(); } catch {}
      activeEngineProcs.delete(id);
    }
  });

  // Safe workspace-scoped filesystem tools
  ipcMain.handle('fs:list-dir', (_event, req) => {
    const root = resolveWorkspaceRoot(req?.cwd);
    const target = resolveSafeWorkspacePath(root, req?.dirPath || '.');
    if (!target) return { ok: false, error: '路径超出工作区根目录限制' };
    try {
      const items = fs.readdirSync(target, { withFileTypes: true }).slice(0, 120);
      const entries = items
        .filter((d) => d.name !== 'node_modules' && d.name !== '.git')
        .map((d) => {
          let size = 0;
          if (!d.isDirectory()) {
            try {
              size = fs.statSync(path.join(target, d.name)).size;
            } catch {
              size = 0;
            }
          }
          return { name: d.name, isDir: d.isDirectory(), size };
        });
      return { ok: true, path: target, entries };
    } catch (err) {
      return { ok: false, error: err?.message || '读取目录失败' };
    }
  });

  ipcMain.handle('fs:read-file', (_event, req) => {
    const root = resolveWorkspaceRoot(req?.cwd);
    const target = resolveSafeWorkspacePath(root, req?.filePath);
    if (!target) return { ok: false, error: '文件路径超出工作区根目录限制' };
    try {
      const content = fs.readFileSync(target, 'utf-8');
      return { ok: true, path: target, content: content.slice(0, 48000) };
    } catch (err) {
      return { ok: false, error: err?.message || '读取文件失败' };
    }
  });

  ipcMain.handle('fs:write-file', (_event, req) => {
    const root = resolveWorkspaceRoot(req?.cwd);
    const target = resolveSafeWorkspacePath(root, req?.filePath);
    if (!target) return { ok: false, error: '文件路径超出工作区根目录限制' };
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, String(req?.content ?? ''), 'utf-8');
      return { ok: true, path: target };
    } catch (err) {
      return { ok: false, error: err?.message || '写入文件失败' };
    }
  });

  ipcMain.handle('fs:read-image-base64', (_event, req) => {
    try {
      const rawPath = String(req?.filePath || '').trim();
      if (!rawPath) return { ok: false, error: '图片路径为空' };
      const target = path.isAbsolute(rawPath)
        ? path.resolve(rawPath)
        : path.resolve(resolveWorkspaceRoot(req?.cwd), rawPath);
      if (!fs.existsSync(target)) return { ok: false, error: '未找到生成的图片文件' };

      const ext = path.extname(target).toLowerCase();
      const mimeMap = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
      };
      const mimeType = mimeMap[ext];
      if (!mimeType) return { ok: false, error: '不支持的图片格式' };

      const stat = fs.statSync(target);
      if (stat.size > 15 * 1024 * 1024) return { ok: false, error: '图片超过 15MB 限制' };

      const b64 = fs.readFileSync(target).toString('base64');
      return { ok: true, mimeType, dataUrl: `data:${mimeType};base64,${b64}` };
    } catch (err) {
      return { ok: false, error: err?.message || '读取图片失败' };
    }
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    desktopPrefs = loadPrefs();
    protocol.handle(APP_SCHEME, (request) => {
      const filePath = resolveOutFile(request.url);
      return net.fetch(pathToFileURL(filePath).toString());
    });

    setupIpcHandlers();
    createWindow();
    createTray();
    registerGlobalShortcut();

    app.on('activate', () => {
      if (!mainWindow) {
        createWindow();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    for (const proc of activeEngineProcs.values()) {
      try { proc.kill(); } catch {}
    }
    activeEngineProcs.clear();
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !desktopPrefs.minimizeToTray) {
      app.quit();
    }
  });
}
