import { languages, setPreference, usePreference } from '@/lib/locale';
import { useTranslate } from '@/lib/locale';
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
  const tr = useTranslate();
  const desktop = useDesktop();
  return <div className="tools">
    <input placeholder={tr('工作区文件夹路径')} aria-label={tr('工作区路径')} value={value} onChange={(event) => change(event.target.value)}/>
    {desktop && <IconButton label={tr('选择目录')} onClick={async () => {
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
  const tr = useTranslate();
  const { workspaces, activeWorkspace, removeWorkspace } = useHub();
  const [folder, setFolder] = useState('');
  return <Modal title={tr('本地工作区')} close={close}>
    <div className="fields">
      {workspaces.map((path) => <div className="row" key={path}>
        <button className="path" onClick={() => { selectFolder(path); close(); }}>
          {path === activeWorkspace ? <Check/> : <FolderOpen/>}{path}
        </button>
        <IconButton label={tr('移除目录')} onClick={() => {
          removeWorkspace(path);
          void syncDesktopPrefs({ cliWorkingDir: useHub.getState().activeWorkspace });
        }}><Trash2/></IconButton>
      </div>)}
      <FolderField value={folder} change={setFolder}/>
      <div className="row">
        <button className="quiet" onClick={() => { selectFolder(''); close(); }}>{tr('取消选择')}</button>
        <button className="primary" disabled={!folder.trim()} onClick={() => { selectFolder(folder); close(); }}>{tr('添加并使用')}</button>
      </div>
    </div>
  </Modal>;
}

const tabs = { gemini: 'Gemini API', mcp: 'MCP 服务', appearance: '外观', desktop: '桌面与数据' };

export function Settings({ appearance }: { appearance: AppearanceState }) {
  const tr = useTranslate();
  const preference = usePreference();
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
    catch (error) { toast.error(error instanceof Error ? error.message : tr('操作失败')); }
    finally { setBusy(false); }
  };
  const refreshModels = () => attempt(async () => {
    const result = await listGeminiModels({ apiKey: key.trim(), baseUrl: baseUrl.trim() });
    if (!result.ok) throw new Error(result.error);
    setCatalog(result.models);
    if (!result.models.some(item => item.value === model)) setModel(result.models[0].value);
    toast.success(tr('已获取') + ' ' + result.models.length + ' ' + tr('个模型，保存后生效'));
  });
  const save = (test: boolean) => attempt(async () => {
    const config = { apiKey: key.trim(), defaultModel: model, baseUrl: baseUrl.trim(), enabled: true };
    if (config.baseUrl && !isSafeHttpUrl(config.baseUrl)) throw new Error(tr('请填写有效的服务地址'));
    if (test) {
      const result = await callGemini({ ...config, model, ping: true });
      if (!result.ok) throw new Error(result.error);
    }
    hub.updateGeminiSettings({ ...config, catalog: catalog === API_MODELS ? undefined : catalog });
    toast.success(test ? tr('连接成功，设置已保存') : tr('设置已保存'));
  });

  return <Modal title={tr('设置')} close={close}>
    <label className="row language-picker">{tr('界面语言')}
      <select value={preference} onChange={event => setPreference(event.target.value)}>
        <option value="system">{tr('跟随系统')}</option>
        {Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
    </label>
    <div className="tabs">{(Object.keys(tabs) as (keyof typeof tabs)[]).map((name) =>
      <button key={name} className={tab === name ? 'selected' : ''} onClick={() => setTab(name)}>{tr(tabs[name])}</button>)}</div>
    {tab === 'appearance' && <Appearance state={appearance}/>}
    <div className="fields" hidden={tab !== 'gemini'}>
      <label>API Key</label><div className="tools">
        <input type={visible ? 'text' : 'password'} placeholder={tr('输入 Google AI Studio API Key')} aria-label="API Key"
          value={key} onChange={(event) => { setKey(event.target.value); setCatalog(API_MODELS); }}/>
        <IconButton label={tr('切换密钥可见性')} onClick={() => setVisible(!visible)}>{visible ? <EyeOff/> : <Eye/>}</IconButton>
      </div>
      <div className="row"><label htmlFor="api-model">{tr('默认模型')}</label>
        <button disabled={!key.trim() || busy} onClick={refreshModels}>{tr('同步可用模型')}</button></div>
      <select id="api-model" value={model} onChange={(event) => setModel(event.target.value)}>
        {!catalog.some(item => item.value === model) && <option value={model}>{model}</option>}
        {catalog.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <label>{tr('服务地址 · 可选')}<input placeholder="https://generativelanguage.googleapis.com" value={baseUrl}
        onChange={(event) => { setBaseUrl(event.target.value); setCatalog(API_MODELS); }}/></label>
      <div className="row"><button className="outline" disabled={busy || !key.trim()} onClick={() => void save(true)}>{tr('测试并保存')}</button>
        <button className="primary" disabled={busy} onClick={() => void save(false)}>{tr('保存配置')}</button></div>
    </div>
    <div className="fields" hidden={tab !== 'mcp'}>
      {integrations.mcpServers.map((server) => <div key={server.id} className="tile">
        <div className="row"><strong>{server.name}</strong>
          <Toggle label={tr('启用服务')} checked={server.enabled} change={(enabled) => hub.updateMcpServer(server.id, { enabled })}/></div>
        <small>{server.endpoint} · {server.transport}</small>
        <small>{server.discoveredTools?.join(' · ')}</small>
        <div className="row">
          <button disabled={busy} className="outline" onClick={() => void attempt(async () => {
            const health = await checkMcpHealth({ endpoint: server.endpoint, authHeader: server.authHeader, transport: server.transport });
            hub.updateMcpServer(server.id, { lastStatus: health.status, discoveredTools: health.discoveredTools });
            if (!health.ok) throw new Error(health.message);
            toast.success(health.message);
          })}>{tr('检查连接 ·')} {server.lastStatus === 'online' ? tr('在线') : server.lastStatus === 'offline' ? tr('离线') : tr('未检测')}</button>
          <IconButton label={tr('删除服务')} onClick={() => { if (confirm(tr('删除这个服务？'))) hub.deleteMcpServer(server.id); }}><Trash2/></IconButton>
        </div>
      </div>)}
      <form className="fields" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const endpoint = String(values.get('endpoint')).trim();
        const name = String(values.get('name')).trim();
        if (!name || !isSafeHttpUrl(endpoint)) return toast.error(tr('请填写服务名称和有效地址'));
        hub.addMcpServer({ name, endpoint, authHeader: String(values.get('auth')).trim(),
          transport: values.get('transport') as McpTransport, enabled: true });
        event.currentTarget.reset();
      }}>
        <h3>{tr('新增服务')}</h3>
        <input name="name" required placeholder={tr('服务名称')}/>
        <input name="endpoint" required placeholder="http://localhost:3100/mcp"/>
        <select name="transport" aria-label={tr('传输协议')}><option value="streamable-http">Streamable HTTP</option>
          <option value="sse">SSE</option><option value="stdio-bridge">Stdio Bridge</option></select>
        <input name="auth" type="password" placeholder={tr('Authorization 请求头 · 可选')}/>
        <button className="primary"><Plus/>{tr('添加服务')}</button>
      </form>
    </div>
    <div className="fields" hidden={tab !== 'desktop'}>
      {desktop && <>
        <div className="row">{tr('关闭时最小化到托盘')}<Toggle label={tr('最小化到托盘')} checked={integrations.desktop.minimizeToTray}
          change={(minimizeToTray) => { hub.updateDesktopSettings({ minimizeToTray }); void syncDesktopPrefs({ minimizeToTray }); }}/></div>
        <div className="row"><span>Antigravity · {detectedEngines?.agy.installed ? tr('已安装') : tr('未检测到')}<br/>
          Gemini CLI · {detectedEngines?.geminiCli.installed ? tr('已安装') : tr('未检测到')}</span>
          {!detectedEngines?.geminiCli.installed && <button className="outline" disabled={busy} onClick={() => void attempt(async () => {
            const result = await installGeminiCli();
            if (!result.ok) throw new Error(result.error || tr('安装失败'));
            hub.setDetectedEngines(await detectLocalEngines());
          })}>{tr('安装 Gemini CLI')}</button>}
        </div>
        {hub.agyUsage.map((usage) => <small key={usage.group + usage.metric}>{usage.group} · {usage.metric} {tr('剩余')} {usage.remainingPct}% · {usage.resetAt}</small>)}
      </>}
      <h3>{tr('默认工作区')}</h3>
      <FolderField value={folder} change={setFolder}/>
      <button className="outline" onClick={() => { selectFolder(folder); toast.success(tr('工作区已保存')); }}>{tr('保存路径')}</button>
      <h3>{tr('本地数据')}</h3>
      <div className="row">{tr('导出时移除密钥')}<Toggle label={tr('导出时移除密钥')} checked={redact} change={setRedact}/></div>
      <div className="tools">
        <button className="outline" onClick={() => downloadJsonBundle(createExportBundle(hub.getPersistedSnapshot(), { redactSecrets: redact }))}><Download/>{tr('导出')}</button>
        <button className="outline" onClick={() => file.current?.click()}><Upload/>{tr('导入')}</button>
        <input hidden ref={file} type="file" accept=".json" onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = '';
          if (!selected) return;
          void attempt(async () => {
            const result = parseAndValidateImportBundle(await selected.text());
            if (!result.ok) throw new Error(result.error);
            if (!confirm(tr('导入将替换当前数据。') + result.warnings.join(' ') + tr('继续？'))) return;
            hub.importFullState(result.state);
            close();
            toast.success(tr('备份已导入'));
          });
        }}/>
        {desktop && <button onClick={() => void openUserDataDirectory()}>{tr('数据目录')}</button>}
      </div>
      <button className="danger" onClick={() => {
        if (confirm(tr('清除所有本地会话与配置并恢复默认设置？'))) {
          hub.resetToFactoryDefaults();
          void appearance.save(initialWallpaper);
          void syncDesktopPrefs(useHub.getState().integrations.desktop);
          close();
        }
      }}>{tr('恢复出厂设置')}</button>
    </div>
  </Modal>;
}
