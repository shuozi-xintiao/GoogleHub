const { spawn } = require('node:child_process');
const { findExecutable, execCapture } = require('./processes.cjs');

function registerTerminal(ipcMain, resolveWorkspaceRoot) {
  ipcMain.handle('cli:run', async (_event, req) => {
    const start = Date.now();
    const command = String(req?.command || '').trim();
    if (!command) {
      return { ok: false, stdout: '', stderr: '', exitCode: null, durationMs: 0, error: '命令不能为空' };
    }

    const windows = process.platform === 'win32';
    const shell = windows
      ? 'powershell.exe'
      : process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash');
    const args = windows ? ['-NoProfile', '-Command', command] : ['-lc', command];
    const result = await execCapture(shell, args, {
      cwd: resolveWorkspaceRoot(req?.cwd),
      timeoutMs: Number(req?.timeoutMs) || 45_000,
    });
    const { ok, stdout, stderr, exitCode, timedOut } = result;
    const reason = exitCode === null ? stderr : `退出码 ${exitCode}`;
    return {
      ok,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      exitCode,
      durationMs: Date.now() - start,
      error: ok ? undefined : timedOut ? '命令执行超时' : reason,
    };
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
}

module.exports = { registerTerminal };
