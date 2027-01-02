const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');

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
      resolve({ ok: false, stdout, stderr: stderr || 'timeout', exitCode: null, timedOut: true });
    }, timeoutMs);
    child.stdout?.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr?.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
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

module.exports = { findExecutable, getAgyPath, getGeminiCliPath, execCapture };
