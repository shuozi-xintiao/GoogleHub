const { spawn } = require('node:child_process');
const { findExecutable, getAgyPath, getGeminiCliPath, execCapture } = require('./processes.cjs');

function agyArgs(req, prompt, format) {
  const mode = req.permissionMode || 'standard';
  const flag = mode === 'readonly' ? 'plan' : mode === 'full' ? 'auto' : 'accept-edits';
  const args = ['-p', prompt, '--output-format', format, '--mode', flag];
  const model = String(req.model || '').trim();
  const conversationId = String(req.conversationId || '').trim();
  if (model) args.push('--model', model);
  if (conversationId) args.push('--conversation', conversationId);
  if (mode === 'full') args.push('--dangerously-skip-permissions');
  return args;
}

function parseAgyLine(raw) {
  const line = raw.trim();
  if (!line) return null;
  try {
    return { type: 'agy-event', event: JSON.parse(line) };
  } catch {
    return { type: 'raw', text: line };
  }
}

function registerEngines(ipcMain, resolveWorkspaceRoot, requests) {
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
    const [res, status] = await Promise.all([
      execCapture(agyPath, ['usage'], { timeoutMs: 15000 }),
      execCapture(agyPath, ['login', '--status'], { timeoutMs: 10000 }),
    ]);
    const email = status.ok ? (status.stdout + status.stderr).match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0] : undefined;
    const lines = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const items = [];
    for (const line of lines) {
      const parts = line.split('\t');
      if (parts.length >= 3) {
        const match = parts[2].trim().match(/^(\d+(?:\.\d+)?)%$/);
        const disabled = parts[2].trim() === 'disabled';
        if (!disabled && !match) continue;
        items.push({
          group: parts[0].trim(),
          metric: parts[1].trim(),
          remainingPct: disabled ? null : Math.min(100, Number(match[1])),
          resetAt: (parts[3] || '').trim(),
        });
      }
    }
    return { ok: items.length > 0, items, email, signedIn: status.ok, error: items.length > 0 ? undefined : res.stderr.trim() || '未获取到配额' };
  });

  function startStream(sender, req, isAgy) {
    const requestId = String(req?.requestId || '');
    const emit = (payload) => {
      if (payload && !sender.isDestroyed()) sender.send('engine:chunk', { requestId, ...payload });
    };
    const prompt = String(req?.prompt || '').trim();
    if (!prompt) return emit({ type: 'error', error: '指令不能为空' });

    const executable = isAgy ? getAgyPath() : getGeminiCliPath();
    if (isAgy && !executable) {
      return emit({ type: 'error', error: '未检测到本机 Antigravity (agy.exe)' });
    }
    const cwd = resolveWorkspaceRoot(req.cwd);
    const exe = executable || (process.platform === 'win32' ? 'npx.cmd' : 'npx');
    const args = isAgy
      ? agyArgs(req, prompt, 'stream-json')
      : executable ? ['-p', prompt] : ['--yes', '@google/gemini-cli', '-p', prompt];

    let child;
    try {
      child = spawn(exe, args, { cwd, windowsHide: true });
    } catch (err) {
      return emit({ type: 'error', error: err.message });
    }

    let finished = false;
    let buffer = '';
    let stderr = '';
    const release = requests.track(sender, requestId, () => {
      finished = true;
      child.kill();
    });

    child.stdout?.setEncoding('utf8').on('data', (chunk) => {
      if (finished) return;
      if (!isAgy) return emit({ type: 'text-delta', delta: chunk });
      const lines = (buffer + chunk).split(/\r?\n/);
      buffer = lines.pop();
      for (const line of lines) emit(parseAgyLine(line));
    });
    child.stderr?.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.once('error', (err) => {
      if (finished) return;
      finished = true;
      release();
      emit({ type: 'error', error: err.message });
    });
    child.once('close', (exitCode) => {
      if (finished) return;
      finished = true;
      release();
      if (buffer) emit(parseAgyLine(buffer));
      emit({ type: 'done', exitCode, stderr: stderr.trim() });
    });
  }

  ipcMain.handle('agy:run-start', ({ sender }, req) => startStream(sender, req, true));
  ipcMain.handle('gemini-cli:run-start', ({ sender }, req) => startStream(sender, req, false));

  ipcMain.handle('agy:run-sync', async (_event, req) => {
    const start = Date.now();
    const agyPath = getAgyPath();
    if (!agyPath) return { ok: false, error: '未检测到本机 Antigravity (agy.exe)', durationMs: 0 };
    const prompt = String(req?.prompt || '').trim();
    if (!prompt) return { ok: false, error: '指令不能为空', durationMs: 0 };

    const cwd = resolveWorkspaceRoot(req?.cwd);
    const args = agyArgs(req, prompt, 'json');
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
}

module.exports = { registerEngines };
