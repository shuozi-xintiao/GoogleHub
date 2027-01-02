import { useRef, useState } from 'react';
import { Check, Download, Eye, EyeOff, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { API_MODELS } from '@/data/models';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { callGemini, listGeminiModels, checkMcpHealth, detectLocalEngines, installGeminiCli, openUserDataDirectory,
  pickLocalFolder, syncDesktopPrefs } from '@/lib/desktop-bridge';
import { createExportBundle, downloadJsonBundle, parseAndValidateImportBundle } from '@/lib/storage-io';
import { isSafeHttpUrl } from '@/lib/utils';
import type { McpTransport } from '@/types';
import { useDesktop } from '@/hooks/use-desktop';
import { initialWallpaper } from '@/lib/wallpaper';
import { Appearance, type AppearanceState } from './appearance';
import { IconButton, Modal, Toggle } from './common';

function FolderField({ value, change }: { value: string; change: (value: string) => void }) {
  const desktop = useDesktop();
  return <div className="tools">
    <input placeholder="工作区文件夹路径" aria-label="工作区路径" value={value} onChange={(event) => change(event.target.value)}/>
    {desktop && <IconButton label="选择目录" onClick={async () => {
      const result = await pickLocalFolder();
      if (result.path) change(result.path);
      else if (result.error) toast.error(result.error);
    }}><FolderOpen/></IconButton>}
  </div>;
}

function selectFolder(path: string) {
  const store = useHub.getState();
  if (path.trim()) store.addWorkspace(path.trim());
  else store.setActiveWorkspace('');
  void syncDesktopPrefs({ cliWorkingDir: useHub.getState().activeWorkspace });
}

export function Workspaces({ close }: { close: () => void }) {
  const { workspaces, activeWorkspace, removeWorkspace } = useHub();
  const [folder, setFolder] = useState('');
  return <Modal title="本地工作区" close={close}>
    <div className="fields">
      {workspaces.map((path) => <div className="row" key={path}>
        <button className="path" onClick={() => { selectFolder(path); close(); }}>
          {path === activeWorkspace ? <Check/> : <FolderOpen/>}{path}
        </button>
        <IconButton label="移除目录" onClick={() => {
          removeWorkspace(path);
          void syncDesktopPrefs({ cliWorkingDir: useHub.getState().activeWorkspace });
        }}><Trash2/></IconButton>
      </div>)}
      <FolderField value={folder} change={setFolder}/>
      <div className="row">
        <button className="quiet" onClick={() => { selectFolder(''); close(); }}>取消选择</button>
        <button className="primary" disabled={!folder.trim()} onClick={() => { selectFolder(folder); close(); }}>添加并使用</button>
      </div>
    </div>
  </Modal>;
}

const tabs = { gemini: 'Gemini API', mcp: 'MCP 服务', appearance: '外观', desktop: '桌面与数据' };

export function Settings({ appearance }: { appearance: AppearanceState }) {
  const hub = useHub();
  const { integrations, activeWorkspace, detectedEngines } = hub;
  const [tab, setTab] = useState<keyof typeof tabs>(hub.settingsInitialTab);
  const [catalog, setCatalog] = useState(integrations.gemini.catalog ?? API_MODELS);
  const [model, setModel] = useState(integrations.gemini.defaultModel);
  const [key, setKey] = useState(integrations.gemini.apiKey);
  const [baseUrl, setBaseUrl] = useState(integrations.gemini.baseUrl || '');
  const [visible, setVisible] = useState(false);
  const [redact, setRedact] = useState(true);
  const [folder, setFolder] = useState(activeWorkspace || integrations.desktop.cliWorkingDir);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const desktop = useDesktop();
  const close = () => hub.setSettingsModalOpen(false);

  const attempt = async (task: () => Promise<void>) => {
    setBusy(true);
    try { await task(); }
    catch (error) { toast.error(error instanceof Error ? error.message : '操作失败'); }
    finally { setBusy(false); }
  };
  const refreshModels = () => attempt(async () => {
    const result = await listGeminiModels({ apiKey: key.trim(), baseUrl: baseUrl.trim() });
    if (!result.ok) throw new Error(result.error);
    setCatalog(result.models);
    if (!result.models.some(item => item.value === model)) setModel(result.models[0].value);
    toast.success('已获取 ' + result.models.length + ' 个模型，保存后生效');
  });
  const save = (test: boolean) => attempt(async () => {
    const config = { apiKey: key.trim(), defaultModel: model, baseUrl: baseUrl.trim(), enabled: true };
    if (config.baseUrl && !isSafeHttpUrl(config.baseUrl)) throw new Error('请填写有效的服务地址');
    if (test) {
      const result = await callGemini({ ...config, model, ping: true });
      if (!result.ok) throw new Error(result.error);
    }
    hub.updateGeminiSettings({ ...config, catalog: catalog === API_MODELS ? undefined : catalog });
    toast.success(test ? '连接成功，设置已保存' : '设置已保存');
  });

  return <Modal title="设置" close={close}>
    <div className="tabs">{(Object.keys(tabs) as (keyof typeof tabs)[]).map((name) =>
      <button key={name} className={tab === name ? 'selected' : ''} onClick={() => setTab(name)}>{tabs[name]}</button>)}</div>
    {tab === 'appearance' && <Appearance state={appearance}/>}
    <div className="fields" hidden={tab !== 'gemini'}>
      <label>API Key</label><div className="tools">
        <input type={visible ? 'text' : 'password'} placeholder="输入 Google AI Studio API Key" aria-label="API Key"
          value={key} onChange={(event) => { setKey(event.target.value); setCatalog(API_MODELS); }}/>
        <IconButton label="切换密钥可见性" onClick={() => setVisible(!visible)}>{visible ? <EyeOff/> : <Eye/>}</IconButton>
      </div>
      <div className="row"><label htmlFor="api-model">默认模型</label>
        <button disabled={!key.trim() || busy} onClick={refreshModels}>同步可用模型</button></div>
      <select id="api-model" value={model} onChange={(event) => setModel(event.target.value)}>
        {!catalog.some(item => item.value === model) && <option value={model}>{model}</option>}
        {catalog.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <label>服务地址 · 可选<input placeholder="https://generativelanguage.googleapis.com" value={baseUrl}
        onChange={(event) => { setBaseUrl(event.target.value); setCatalog(API_MODELS); }}/></label>
      <div className="row"><button className="outline" disabled={busy || !key.trim()} onClick={() => void save(true)}>测试并保存</button>
        <button className="primary" disabled={busy} onClick={() => void save(false)}>保存配置</button></div>
    </div>
    <div className="fields" hidden={tab !== 'mcp'}>
      {integrations.mcpServers.map((server) => <div key={server.id} className="tile">
        <div className="row"><strong>{server.name}</strong>
          <Toggle label="启用服务" checked={server.enabled} change={(enabled) => hub.updateMcpServer(server.id, { enabled })}/></div>
        <small>{server.endpoint} · {server.transport}</small>
        <small>{server.discoveredTools?.join(' · ')}</small>
        <div className="row">
          <button disabled={busy} className="outline" onClick={() => void attempt(async () => {
            const health = await checkMcpHealth({ endpoint: server.endpoint, authHeader: server.authHeader, transport: server.transport });
            hub.updateMcpServer(server.id, { lastStatus: health.status, discoveredTools: health.discoveredTools });
            if (!health.ok) throw new Error(health.message);
            toast.success(health.message);
          })}>检查连接 · {server.lastStatus === 'online' ? '在线' : server.lastStatus === 'offline' ? '离线' : '未检测'}</button>
          <IconButton label="删除服务" onClick={() => { if (confirm('删除这个服务？')) hub.deleteMcpServer(server.id); }}><Trash2/></IconButton>
        </div>
      </div>)}
      <form className="fields" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const endpoint = String(values.get('endpoint')).trim();
        const name = String(values.get('name')).trim();
        if (!name || !isSafeHttpUrl(endpoint)) return toast.error('请填写服务名称和有效地址');
        hub.addMcpServer({ name, endpoint, authHeader: String(values.get('auth')).trim(),
          transport: values.get('transport') as McpTransport, enabled: true });
        event.currentTarget.reset();
      }}>
        <h3>新增服务</h3>
        <input name="name" required placeholder="服务名称"/>
        <input name="endpoint" required placeholder="http://localhost:3100/mcp"/>
        <select name="transport" aria-label="传输协议"><option value="streamable-http">Streamable HTTP</option>
          <option value="sse">SSE</option><option value="stdio-bridge">Stdio Bridge</option></select>
        <input name="auth" type="password" placeholder="Authorization 请求头 · 可选"/>
        <button className="primary"><Plus/>添加服务</button>
      </form>
    </div>
    <div className="fields" hidden={tab !== 'desktop'}>
      {desktop && <>
        <div className="row">关闭时最小化到托盘<Toggle label="最小化到托盘" checked={integrations.desktop.minimizeToTray}
          change={(minimizeToTray) => { hub.updateDesktopSettings({ minimizeToTray }); void syncDesktopPrefs({ minimizeToTray }); }}/></div>
        <div className="row"><span>Antigravity · {detectedEngines?.agy.installed ? '已安装' : '未检测到'}<br/>
          Gemini CLI · {detectedEngines?.geminiCli.installed ? '已安装' : '未检测到'}</span>
          {!detectedEngines?.geminiCli.installed && <button className="outline" disabled={busy} onClick={() => void attempt(async () => {
            const result = await installGeminiCli();
            if (!result.ok) throw new Error(result.error || '安装失败');
            hub.setDetectedEngines(await detectLocalEngines());
          })}>安装 Gemini CLI</button>}
        </div>
        {hub.agyUsage.map((usage) => <small key={usage.group + usage.metric}>{usage.group} · {usage.metric} 剩余 {usage.remainingPct}% · {usage.resetAt}</small>)}
      </>}
      <h3>默认工作区</h3>
      <FolderField value={folder} change={setFolder}/>
      <button className="outline" onClick={() => { selectFolder(folder); toast.success('工作区已保存'); }}>保存路径</button>
      <h3>本地数据</h3>
      <div className="row">导出时移除密钥<Toggle label="导出时移除密钥" checked={redact} change={setRedact}/></div>
      <div className="tools">
        <button className="outline" onClick={() => downloadJsonBundle(createExportBundle(hub.getPersistedSnapshot(), { redactSecrets: redact }))}><Download/>导出</button>
        <button className="outline" onClick={() => file.current?.click()}><Upload/>导入</button>
        <input hidden ref={file} type="file" accept=".json" onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = '';
          if (!selected) return;
          void attempt(async () => {
            const result = parseAndValidateImportBundle(await selected.text());
            if (!result.ok) throw new Error(result.error);
            if (!confirm('导入将替换当前数据。' + result.warnings.join(' ') + '继续？')) return;
            hub.importFullState(result.state);
            close();
            toast.success('备份已导入');
          });
        }}/>
        {desktop && <button onClick={() => void openUserDataDirectory()}>数据目录</button>}
      </div>
      <button className="danger" onClick={() => {
        if (confirm('清除所有本地会话与配置并恢复默认设置？')) {
          hub.resetToFactoryDefaults();
          void appearance.save(initialWallpaper);
          void syncDesktopPrefs(useHub.getState().integrations.desktop);
          close();
        }
      }}>恢复出厂设置</button>
    </div>
  </Modal>;
}
