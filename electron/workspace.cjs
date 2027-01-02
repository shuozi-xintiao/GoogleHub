const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

function resolveWorkspaceRoot(cwd, defaultDir) {
  if (cwd && fs.existsSync(String(cwd))) {
    return path.resolve(String(cwd));
  }
  if (defaultDir && fs.existsSync(defaultDir)) {
    return path.resolve(defaultDir);
  }
  return path.resolve(os.homedir());
}

function resolveSafeWorkspacePath(root, relPath) {
  const resolved = path.resolve(root, String(relPath || '.'));
  const rel = path.relative(root, resolved);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    return null;
  }
  return resolved;
}

function editorTarget(cwd, relative) {
  if (!cwd || !path.isAbsolute(cwd)) throw new Error('请先选择工作区');
  const root = fs.realpathSync(cwd);
  const target = resolveSafeWorkspacePath(root, relative);
  if (!target) throw new Error('该路径不在当前工作区内');
  const actual = fs.realpathSync(target);
  if (!resolveSafeWorkspacePath(root, actual)) throw new Error('该链接指向工作区外部');
  return actual;
}

function readSource(target) {
  const stat = fs.statSync(target);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('编辑器支持 2 MB 以内的文本文件');
  const bytes = fs.readFileSync(target);
  if (bytes.includes(0)) throw new Error('该文件是二进制文件或非 UTF-8 文本');
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

function registerWorkspace(ipcMain, resolveWorkspaceRoot, onWrite) {
  ipcMain.handle('fs:list-dir', (_event, req) => {
    const root = resolveWorkspaceRoot(req?.cwd);
    const target = resolveSafeWorkspacePath(root, req?.dirPath || '.');
    if (!target) return { ok: false, error: '路径超出工作区根目录限制' };
    try {
      if (req?.editor) {
        const folder = editorTarget(req.cwd, req.dirPath);
        const entries = fs.readdirSync(folder, { withFileTypes: true })
          .filter(item => (item.isFile() || item.isDirectory()) && !['node_modules', '.git', '.next'].includes(item.name))
          .map(item => ({ name: item.name, isDir: item.isDirectory(), size: 0 }))
          .sort((first, second) => Number(second.isDir) - Number(first.isDir) || first.name.localeCompare(second.name));
        return { ok: true, path: folder, entries };
      }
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
      if (req?.editor) {
        const file = editorTarget(req.cwd, req.filePath);
        return { ok: true, path: file, content: readSource(file) };
      }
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
      if (typeof req?.original === 'string') {
        const file = editorTarget(req.cwd, req.filePath);
        if (readSource(file) !== req.original) throw new Error('文件已在外部修改，请先复制你的改动，再重新载入');
        if (Buffer.byteLength(req.content) > 2 * 1024 * 1024) throw new Error('文件已超过编辑器大小限制');
        fs.writeFileSync(file, req.content, 'utf8');
        onWrite?.(file, true);
        return { ok: true, path: file };
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, String(req?.content ?? ''), 'utf-8');
      onWrite?.(target, false);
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

module.exports = { resolveWorkspaceRoot, registerWorkspace, editorTarget, readSource };
