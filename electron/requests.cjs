function createRequests(ipcMain) {
  const pending = new Map();

  function track(sender, requestId, cancel) {
    const key = `${sender.id}:${requestId}`;
    pending.get(key)?.();
    const release = () => {
      if (pending.get(key) === abort) pending.delete(key);
      sender.removeListener('destroyed', abort);
    };
    const abort = () => {
      release();
      cancel();
    };
    pending.set(key, abort);
    sender.once('destroyed', abort);
    return release;
  }

  ipcMain.handle('engine:abort', ({ sender }, requestId) => {
    pending.get(`${sender.id}:${requestId}`)?.();
  });

  return {
    track,
    abortAll() {
      for (const abort of pending.values()) abort();
    },
  };
}

module.exports = { createRequests };
