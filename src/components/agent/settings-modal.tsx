'use client';

import * as React from 'react';
import {
  Eye,
  EyeOff,
  Save,
  Loader2,
  CheckCircle2,
  Plus,
  Trash2,
  Activity,
  Download,
  Upload,
  RotateCcw,
  FolderOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import type { McpServerConfig, McpTransport } from '@/types';
import { useAgentStore } from '@/store/use-agent-store';
import {
  callGemini,
  checkMcpHealth,
  getDesktopInfo,
  openUserDataDirectory,
  syncDesktopPrefs,
} from '@/lib/desktop-bridge';
import {
  createExportBundle,
  downloadJsonBundle,
  parseAndValidateImportBundle,
} from '@/lib/storage-io';
import { Dialog } from '@/components/ui/dialog';
import { Tabs } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

export function SettingsModal() {
  const open = useAgentStore((s) => s.settingsModalOpen);
  const setOpen = useAgentStore((s) => s.setSettingsModalOpen);
  const initialTab = useAgentStore((s) => s.settingsInitialTab);
  const integrations = useAgentStore((s) => s.integrations);
  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const theme = useAgentStore((s) => s.theme);

  const setTheme = useAgentStore((s) => s.setTheme);
  const updateGeminiSettings = useAgentStore((s) => s.updateGeminiSettings);
  const updateDesktopSettings = useAgentStore((s) => s.updateDesktopSettings);
  const setAutoOpenCompanion = useAgentStore((s) => s.setAutoOpenCompanion);
  const addWorkspace = useAgentStore((s) => s.addWorkspace);
  const addMcpServer = useAgentStore((s) => s.addMcpServer);
  const updateMcpServer = useAgentStore((s) => s.updateMcpServer);
  const deleteMcpServer = useAgentStore((s) => s.deleteMcpServer);
  const getPersistedSnapshot = useAgentStore((s) => s.getPersistedSnapshot);
  const importFullState = useAgentStore((s) => s.importFullState);
  const resetToFactoryDefaults = useAgentStore((s) => s.resetToFactoryDefaults);

  const [tab, setTab] = React.useState<'gemini' | 'mcp' | 'desktop'>(initialTab);
  const [apiKey, setApiKey] = React.useState('');
  const [defaultModel, setDefaultModel] = React.useState('gemini-2.5-pro');
  const [baseUrl, setBaseUrl] = React.useState('');
  const [showKey, setShowKey] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{ ok: boolean; msg: string } | null>(null);

  const [mcpName, setMcpName] = React.useState('');
  const [mcpEndpoint, setMcpEndpoint] = React.useState('http://localhost:3100/mcp');
  const [mcpTransport, setMcpTransport] = React.useState<McpTransport>('streamable-http');
  const [mcpAuth, setMcpAuth] = React.useState('');
  const [checkingId, setCheckingId] = React.useState<string | null>(null);

  const [workingDir, setWorkingDir] = React.useState('');
  const [redactSecrets, setRedactSecrets] = React.useState(true);
  const [desktopInfo, setDesktopInfo] = React.useState({ isDesktop: false, appVersion: '1.0.0' });
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setApiKey(integrations.gemini.apiKey);
    setDefaultModel(integrations.gemini.defaultModel);
    setBaseUrl(integrations.gemini.baseUrl ?? '');
    setWorkingDir(activeWorkspace || integrations.desktop.cliWorkingDir || '');
    setTestResult(null);
    setDesktopInfo(getDesktopInfo());
  }, [open, initialTab, integrations, activeWorkspace]);

  const handleSaveGemini = () => {
    updateGeminiSettings({ apiKey: apiKey.trim(), defaultModel, baseUrl: baseUrl.trim(), enabled: true });
    toast.success('已保存 Gemini API 配置');
  };

  const handleTestGemini = async () => {
    if (!apiKey.trim()) {
      toast.error('请先填入 API Key');
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await callGemini({
      apiKey: apiKey.trim(),
      model: defaultModel,
      baseUrl: baseUrl.trim() || undefined,
      ping: true,
    });
    setTesting(false);
    if (res.ok) {
      updateGeminiSettings({ apiKey: apiKey.trim(), defaultModel, baseUrl: baseUrl.trim(), enabled: true });
      setTestResult({ ok: true, msg: `连通成功 · ${res.durationMs ?? 0}ms` });
    } else {
      setTestResult({ ok: false, msg: res.error || '连接失败' });
    }
  };

  const handleAddMcp = () => {
    if (!mcpName.trim() || !mcpEndpoint.trim()) {
      toast.error('请填写 Server 名称与地址');
      return;
    }
    addMcpServer({
      name: mcpName.trim(),
      endpoint: mcpEndpoint.trim(),
      transport: mcpTransport,
      authHeader: mcpAuth.trim() || undefined,
      enabled: true,
      lastStatus: 'unknown',
      discoveredTools: [],
    });
    setMcpName('');
    setMcpAuth('');
    toast.success('已添加 MCP 服务');
  };

  const handleCheckMcp = async (server: McpServerConfig) => {
    setCheckingId(server.id);
    const res = await checkMcpHealth({
      endpoint: server.endpoint,
      authHeader: server.authHeader,
      transport: server.transport,
    });
    updateMcpServer(server.id, {
      lastStatus: res.ok ? 'online' : 'offline',
      discoveredTools: res.discoveredTools ?? [],
    });
    setCheckingId(null);
    if (res.ok) toast.success(res.message);
    else toast.error(res.message);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseAndValidateImportBundle(await file.text());
      if (!parsed.ok) {
        toast.error(parsed.error);
        return;
      }
      importFullState(parsed.state, { keepExistingSecrets: true });
      toast.success('已导入配置');
    } catch {
      toast.error('读取文件失败');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="设置"
      description="配置官方 Gemini API、MCP 服务、外观与桌面行为。所有密钥仅保存在本机。"
      className="max-w-2xl"
    >
      <div className="space-y-5">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'gemini', label: 'Gemini API' },
            { value: 'mcp', label: 'MCP 服务' },
            { value: 'desktop', label: '外观与桌面' },
          ]}
        />

        {tab === 'gemini' ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--fg-secondary)] leading-relaxed">
              Google AI Pro 会员可在 <strong>Google AI Studio</strong> 领取月度开发者 API Credits，配合官方 Key 即可在对话内直接调度 Gemini 推理、Nano Banana 生图与 YouTube 视频理解。
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--fg-secondary)]">Gemini API Key</label>
              <div className="flex items-center gap-2">
                <Input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="font-mono text-xs"
                />
                <Button size="icon" variant="outline" onClick={() => setShowKey((v) => !v)}>
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--fg-secondary)]">默认模型</label>
                <Select
                  value={defaultModel}
                  onChange={(e) => setDefaultModel(e.target.value)}
                  options={[
                    { label: 'gemini-2.5-pro（推荐）', value: 'gemini-2.5-pro' },
                    { label: 'gemini-2.5-flash（极速）', value: 'gemini-2.5-flash' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--fg-secondary)]">自定义代理 Base URL（可选）</label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://generativelanguage.googleapis.com"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            {testResult ? (
              <div
                className={
                  testResult.ok
                    ? 'flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300'
                    : 'rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300'
                }
              >
                {testResult.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                <span>{testResult.msg}</span>
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" disabled={testing} onClick={() => void handleTestGemini()}>
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                测试连通性
              </Button>
              <Button size="sm" variant="primary" onClick={handleSaveGemini}>
                <Save className="h-3.5 w-3.5" />
                保存
              </Button>
            </div>
          </div>
        ) : null}

        {tab === 'mcp' ? (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {integrations.mcpServers.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={
                            s.lastStatus === 'online'
                              ? 'h-2 w-2 rounded-full bg-emerald-500'
                              : s.lastStatus === 'offline'
                                ? 'h-2 w-2 rounded-full bg-rose-500'
                                : 'h-2 w-2 rounded-full bg-zinc-400'
                          }
                        />
                        <span className="text-xs font-medium text-[var(--fg)] truncate">{s.name}</span>
                        <Badge variant="muted">{s.transport}</Badge>
                      </div>
                      <p className="font-mono text-[10px] text-[var(--fg-muted)] truncate mt-0.5">{s.endpoint}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={s.enabled}
                        onCheckedChange={(checked) => updateMcpServer(s.id, { enabled: checked })}
                      />
                      <Button size="xs" variant="outline" disabled={checkingId === s.id} onClick={() => void handleCheckMcp(s)}>
                        {checkingId === s.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Activity className="h-3 w-3" />}
                        检测
                      </Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => deleteMcpServer(s.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  {s.discoveredTools?.length ? (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--border)]">
                      {s.discoveredTools.map((t) => (
                        <Badge key={t} variant="cyan" className="font-mono text-[10px]">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2.5">
              <div className="text-xs font-medium text-[var(--fg)]">添加新的 MCP Server</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input value={mcpName} onChange={(e) => setMcpName(e.target.value)} placeholder="名称（如 colab-mcp / drive-mcp）" />
                <Select
                  value={mcpTransport}
                  onChange={(e) => setMcpTransport(e.target.value as McpTransport)}
                  options={[
                    { label: 'Streamable HTTP', value: 'streamable-http' },
                    { label: 'SSE', value: 'sse' },
                    { label: 'Stdio Bridge', value: 'stdio-bridge' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input value={mcpEndpoint} onChange={(e) => setMcpEndpoint(e.target.value)} placeholder="http://localhost:3100/mcp" className="font-mono text-xs" />
                <Input value={mcpAuth} onChange={(e) => setMcpAuth(e.target.value)} placeholder="Authorization Header（可选）" className="font-mono text-xs" />
              </div>
              <div className="flex justify-end">
                <Button size="xs" variant="secondary" onClick={handleAddMcp}>
                  <Plus className="h-3 w-3" />
                  添加节点
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'desktop' ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[var(--fg)]">界面外观主题</div>
                  <div className="text-[11px] text-[var(--fg-muted)]">清爽浅色或 Antigravity 黑曜石纯黑</div>
                </div>
                <Tabs
                  value={theme}
                  onChange={setTheme}
                  options={[
                    { value: 'light', label: '浅色' },
                    { value: 'dark', label: '深色' },
                  ]}
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border)]">
                <div>
                  <div className="text-xs font-medium text-[var(--fg)]">关闭时最小化到系统托盘</div>
                  <div className="text-[11px] text-[var(--fg-muted)]">随时用 Alt+Shift+G 全局唤起</div>
                </div>
                <Switch
                  checked={integrations.desktop.minimizeToTray}
                  onCheckedChange={async (v) => {
                    updateDesktopSettings({ minimizeToTray: v });
                    await syncDesktopPrefs({ minimizeToTray: v });
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border)]">
                <div>
                  <div className="text-xs font-medium text-[var(--fg)]">调度网页权益时自动滑出右侧面板</div>
                  <div className="text-[11px] text-[var(--fg-muted)]">YouTube、NotebookLM、Flow、Colab</div>
                </div>
                <Switch checked={integrations.autoOpenCompanion} onCheckedChange={setAutoOpenCompanion} />
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border)]">
                <div>
                  <div className="text-xs font-medium text-[var(--fg)]">导出 JSON 默认脱敏密钥</div>
                  <div className="text-[11px] text-[var(--fg-muted)]">安全分享配置备份</div>
                </div>
                <Switch checked={redactSecrets} onCheckedChange={setRedactSecrets} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--fg-secondary)]">默认工作区目录</label>
              <div className="flex items-center gap-2">
                <Input
                  value={workingDir}
                  onChange={(e) => setWorkingDir(e.target.value)}
                  placeholder="例如：D:\projects\my-app 或 ~/projects/my-app"
                  className="font-mono text-xs"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    addWorkspace(workingDir.trim());
                    updateDesktopSettings({ cliWorkingDir: workingDir.trim() });
                    await syncDesktopPrefs({ cliWorkingDir: workingDir.trim() });
                    toast.success('已保存工作区目录');
                  }}
                >
                  保存
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  downloadJsonBundle(createExportBundle(getPersistedSnapshot(), { redactSecrets }));
                  toast.success('已导出 JSON 备份');
                }}
              >
                <Download className="h-3 w-3" />
                导出备份
              </Button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void handleImport(e)} />
              <Button size="xs" variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload className="h-3 w-3" />
                导入备份
              </Button>
              {desktopInfo.isDesktop ? (
                <Button size="xs" variant="outline" onClick={() => void openUserDataDirectory()}>
                  <FolderOpen className="h-3 w-3" />
                  数据目录
                </Button>
              ) : null}
              <div className="flex-1" />
              <Button
                size="xs"
                variant="danger"
                onClick={() => {
                  if (!window.confirm('确认重置全部本地会话与配置吗？')) return;
                  resetToFactoryDefaults();
                  toast.success('已恢复默认状态');
                }}
              >
                <RotateCcw className="h-3 w-3" />
                重置
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
