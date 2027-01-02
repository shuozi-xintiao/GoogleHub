const gemini = require('../shared/gemini.cjs');
const mcp = require('../shared/mcp.cjs');

function registerProviders(ipcMain, requests) {
  ipcMain.handle('gemini:models', (_event, req) => gemini.geminiModels(req));
  ipcMain.handle('gemini:generate', (_event, req) => gemini.geminiGenerate(req));
  ipcMain.handle('gemini:generate-image', (_event, req) => gemini.geminiGenerateImage(req));
  ipcMain.handle('gemini:analyze-youtube', (_event, req) => gemini.geminiAnalyzeYoutube(req));
  ipcMain.handle('mcp:health', (_event, req) => mcp.mcpHealth(req));
  ipcMain.handle('mcp:call', (_event, req) => mcp.mcpCall(req));
  ipcMain.handle('gemini:agent-turn', async ({ sender }, req) => {
    if (!req?.requestId) return gemini.geminiAgentTurn(req);
    const controller = new AbortController();
    const release = requests.track(sender, req.requestId, () => controller.abort());
    try {
      const stream = req.stream ? delta => {
        if (!sender.isDestroyed()) sender.send('engine:chunk', { requestId: req.requestId, type: 'text-delta', delta });
      } : undefined;
      return await gemini.geminiAgentTurn(req, controller.signal, stream);
    } finally {
      release();
    }
  });
}

module.exports = { registerProviders };
