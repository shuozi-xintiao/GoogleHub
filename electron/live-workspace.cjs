const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { editorTarget, readSource } = require('./workspace.cjs');
const { createPreview } = require('./preview.cjs');

const excluded = /^(?:\.|node_modules$|dist$|out$|build$|coverage$|target$|vendor$|__pycache__$|venv$)/i;
const source = /\.(?:[cm]?[jt]sx?|html?|vue|svelte|astro|css|less|s[ac]ss|svg|mdx?|markdown|json|ya?ml|toml|py|rb|php|rs|go|c|cpp|cc|cs|h|hpp|java|kt|swift|dart|sql|sh|ps1|xml|lua|tsx|jsx)$/i;

function projectRoot(cwd) {
  const root = editorTarget(cwd, '.');
  if (root === path.parse(root).root || root === os.homedir() || !fs.statSync(root).isDirectory()) {
    throw new Error('请选择具体项目文件夹');
  }
  return root;
}

function watchProject(sender, root, id) {
  const pending = new Set();
  const ignored = new Set();
  let timer;
  let closed = false;

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (closed || sender.isDestroyed()) return;
    const files = Array.from(pending).slice(-24);
    pending.clear();
    for (const filePath of files) {
      try {
        const file = editorTarget(root, filePath);
        if (ignored.has(file) || fs.statSync(file).size > 1024 * 1024) continue;
        const content = readSource(file);
        if (content) sender.send('workspace:source', { id, path: filePath, content });
      } catch {
        continue;
      }
    }
  }

  function changed(relative) {
    if (!relative || closed) return;
    const filePath = relative.split(path.sep).join('/');
    if (!source.test(filePath) || filePath.split('/').some(segment => excluded.test(segment))) return;
    if (/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|.*\.min\.[cj]s)$/i.test(filePath)) return;
    pending.delete(filePath);
    pending.add(filePath);
    if (!timer) timer = setTimeout(flush, 90);
  }
  const watcher = fs.watch(root, { recursive: true, persistent: false }, (_type, name) => changed(name));
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    watcher.close();
    sender.removeListener('destroyed', close);
  };
  watcher.on('error', close);
  sender.once('destroyed', close);
  return {
    id, sender, close, flush,
    wrote(file, manual) {
      if (manual) {
        ignored.add(file);
        setTimeout(() => ignored.delete(file), 300).unref();
      } else {
        ignored.delete(file);
        changed(path.relative(root, file));
      }
    },
  };
}

function registerLiveWorkspace(ipcMain, getWindow) {
  const preview = createPreview();
  let active;
  const allowed = event => event.sender === getWindow()?.webContents && event.senderFrame === event.sender.mainFrame;
  ipcMain.handle('workspace:watch', (event, { cwd, id }) => {
    if (!allowed(event)) return false;
    active?.close();
    try {
      active = watchProject(event.sender, projectRoot(cwd), id);
      return true;
    } catch {
      active = undefined;
      return false;
    }
  });
  ipcMain.handle('workspace:finish', async (event, { id, abort }) => {
    if (!allowed(event) || active?.id !== id) return;
    if (!abort) await new Promise(resolve => setTimeout(resolve, 140));
    if (active?.id !== id) return;
    if (!abort) active.flush();
    active.close();
    active = undefined;
  });
  ipcMain.handle('workspace:preview', async (event, { cwd, paths, readonly }) => {
    if (!allowed(event)) return { kind: 'none' };
    try {
      return await preview.open(projectRoot(cwd), paths, readonly, event.sender);
    } catch (error) {
      return { kind: 'error', error: error.message || '启动预览失败' };
    }
  });
  ipcMain.handle('workspace:preview-stop', event => { if (allowed(event)) preview.stop(); });
  return {
    wrote: (file, manual) => active?.wrote(file, manual),
    dispose() {
      active?.close();
      preview.stop();
    },
  };
}

module.exports = { registerLiveWorkspace };
