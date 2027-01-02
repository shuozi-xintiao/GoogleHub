const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');
const { editorTarget, readSource } = require('./workspace.cjs');

const host = '127.0.0.1';
const frameworks = [
  { name: 'next', main: 'next/dist/bin/next', args: port => ['dev', '--hostname', host, '--port', port] },
  { name: 'astro', main: 'astro/astro.js', args: port => ['dev', '--host', host, '--port', port] },
  { name: 'vite', main: 'vite/bin/vite.js', args: port => ['--host', host, '--port', port, '--strictPort'] },
];

function availablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, host, () => {
      const port = server.address().port;
      server.close(() => resolve(String(port)));
    });
  });
}

function locate(root, paths) {
  const candidates = paths.slice(-32).reverse().filter(name => /\.(?:html?|[cm]?[jt]sx?|vue|css|less|s[ac]ss|svelte|astro)$/i.test(name));
  if (!candidates.length && paths.length) {
    const selected = paths.at(-1);
    return /\.(md|svg|markdown)$/i.test(selected) ? { entry: selected } : null;
  }
  const first = candidates[0];
  let folder = first ? path.dirname(editorTarget(root, first)) : root;
  let entry = candidates.find(name => /\.html?$/i.test(name));
  while (true) {
    const manifest = path.join(folder, 'package.json');
    if (fs.existsSync(manifest)) {
      const config = JSON.parse(readSource(editorTarget(root, manifest)));
      const packages = { ...config.dependencies, ...config.devDependencies };
      const framework = frameworks.find(item => Object.hasOwn(packages, item.name));
      if (framework) {
        let scan = folder;
        while (true) {
          const cli = path.join(scan, 'node_modules', framework.main);
          if (fs.existsSync(cli)) return { folder, framework, cli: editorTarget(root, cli) };
          if (scan === root || scan === path.dirname(scan)) break;
          scan = path.dirname(scan);
        }
        throw new Error('未找到 ' + framework.name + '，请先安装项目依赖后重试');
      }
    }
    const index = path.join(folder, 'index.html');
    if (!entry && fs.existsSync(index)) entry = path.relative(root, index).split(path.sep).join('/');
    if (folder === root || folder === path.dirname(folder)) break;
    folder = path.dirname(folder);
  }
  return entry ? { entry } : null;
}

function terminate(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode) return;
  try {
    if (process.platform === 'win32') {
      execFileSync(path.join(process.env.SystemRoot, 'System32', 'taskkill.exe'), ['/pid', String(child.pid), '/t', '/f'],
        { windowsHide: true, stdio: 'ignore', timeout: 3000 });
    } else {
      process.kill(-child.pid, 'SIGTERM');
    }
  } catch {
    child.kill();
  }
}

function createPreview() {
  let current;
  let generation = 0;
  function stop() {
    generation++;
    if (!current) return;
    const { child, sender } = current;
    current = null;
    sender.removeListener('destroyed', stop);
    sender.removeListener('did-start-navigation', navigating);
    terminate(child);
  }

  function navigating(_event, details, inPlace, mainFrame) {
    if (typeof details === 'object' ? details.isMainFrame && !details.isSameDocument : mainFrame && !inPlace) stop();
  }

  async function open(root, paths, readonly, sender) {
    const project = locate(root, paths);
    if (!project) return { kind: 'none' };
    if (project.entry) {
      return { kind: 'file', path: project.entry, content: readSource(editorTarget(root, project.entry)) };
    }
    if (readonly) throw new Error('只读模式下不会启动项目进程');
    const { folder, framework, cli } = project;
    if (current?.folder === folder && current.cli === cli && current.child.exitCode === null) return current.ready;
    stop();
    const token = generation;
    const port = await availablePort();
    if (token !== generation || sender.isDestroyed()) return { kind: 'none' };
    const url = 'http://' + host + ':' + port;
    const child = spawn(process.execPath, [cli, ...framework.args(port)], {
      cwd: folder, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NEXT_TELEMETRY_DISABLED: '1', BROWSER: 'none', NO_COLOR: '1' },
    });
    let failure;
    let lastLine = '';
    const log = data => { lastLine = (lastLine + data.toString()).slice(-450); };
    child.stdout.on('data', log);
    child.stderr.on('data', log);
    child.once('error', error => { failure = error.message; });
    sender.once('destroyed', stop);
    sender.on('did-start-navigation', navigating);
    const ready = (async () => {
      const deadline = Date.now() + 45000;
      while (token === generation && Date.now() < deadline) {
        if (failure || child.exitCode !== null || child.signalCode) {
          stop();
          throw new Error(failure || lastLine.trim() || '开发服务器提前退出');
        }
        try {
          const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(1800) });
          await response.body?.cancel();
          if (token === generation) return { kind: 'server', url };
        } catch {
          await wait(220);
        }
      }
      if (token !== generation) return { kind: 'none' };
      stop();
      throw new Error('开发服务器启动超时，请检查项目依赖');
    })();
    current = { folder, cli, child, sender, ready };
    return ready;
  }
  return { open, stop };
}

module.exports = { createPreview };
