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
const { pathToFileURL } = require('node:url');
const { isSafeHttpUrl } = require('../shared/http.cjs');
const { createRequests } = require('./requests.cjs');
const { registerGoogle } = require('./google-services.cjs');
const { registerLiveWorkspace } = require('./live-workspace.cjs');
const { registerProviders } = require('./providers.cjs');
const { registerTerminal } = require('./terminal.cjs');
const { registerEngines } = require('./engines.cjs');
const { resolveWorkspaceRoot, registerWorkspace } = require('./workspace.cjs');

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
const requests = createRequests(ipcMain);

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
    backgroundColor: '#101010',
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

  mainWindow.on('closed', () => { mainWindow = null; });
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

let registeredToggle;
function registerGlobalShortcut() {
  try {
    if (registeredToggle) globalShortcut.unregister(registeredToggle);
    const accelerator = desktopPrefs.globalShortcut || 'Alt+Shift+G';
    registeredToggle = globalShortcut.register(accelerator, () => toggleWindow()) ? accelerator : undefined;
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

  const workspaceRoot = (cwd) => resolveWorkspaceRoot(cwd, desktopPrefs.cliWorkingDir);
  const live = registerLiveWorkspace(ipcMain, () => mainWindow);
  registerWorkspace(ipcMain, workspaceRoot, live.wrote);
  app.once('before-quit', live.dispose);
  registerTerminal(ipcMain, workspaceRoot);
  registerEngines(ipcMain, workspaceRoot, requests);
  registerProviders(ipcMain, requests);
  registerGoogle(ipcMain, () => mainWindow, requests);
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
    requests.abortAll();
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
