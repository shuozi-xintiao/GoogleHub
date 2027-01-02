import { useLocale, useTranslate } from '@/lib/locale';
import { useEffect, useState } from 'react';
import { ArrowUp, ArrowUpRight, Check, Clock3, CodeXml, Compass, Palette, Play, Plus, ShieldCheck, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { GROUP_AGENTS, STARTER_TOPICS } from '@/data/group-agents';
import { useAccount } from '@/lib/google-account';
import { googleTool } from '@/lib/agent/google-tools';
import { GOOGLE_PERKS } from '@/data/google-perks';
import { useNow as useHubTime } from '@/lib/use-now';
import { resolveIcon } from '@/lib/icons';
import { formatRelativeTime } from '@/lib/utils';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { ENGINE_LABELS, type AutomatedTask, type GroupAgentId } from '@/types';
import { runGroupTurn, type GroupRequest } from '@/store/group-turn';
import { useAgentRun } from '@/hooks/use-agent-run';
import { IconButton, Modal, PageTitle, Toggle } from './common';
import { Conversation, Markdown } from './messages';

const roles = { architect: Compass, engineer: CodeXml, designer: Palette, critic: ShieldCheck };

export function Group({ apiModel }: { apiModel: string }) {
  const tr = useTranslate();
  const { engine, groupMessages, groupActiveAgents, toggleGroupAgent, clearGroupMessages } = useHub();
  const { run, running, stop } = useAgentRun();
  const [input, setInput] = useState('');
  const [speaker, setSpeaker] = useState<GroupAgentId | 'summary' | null>(null);
  const start = (request: GroupRequest) => run(async (signal) => {
    if (request.type === 'send') setInput('');
    try {
      await runGroupTurn(useHub.getState(), request, apiModel, signal, setSpeaker);
    } finally {
      if (!signal.aborted) setSpeaker(null);
    }
  });
  const send = () => { if (!running && input.trim()) void start({ type: 'send', text: input.trim() }); };
  return <div className="roundtable">
    <div className="column roster">
      <PageTitle title={tr('智能体群聊')} description={ENGINE_LABELS[engine] + ' ' + tr('· 选择成员，或用 @ 点名发言')}>
        <IconButton label={tr('清空群聊')} onClick={() => {
          if (!running && confirm(tr('清空全部群聊消息？'))) clearGroupMessages();
        }}><Trash2/></IconButton>
      </PageTitle>
      <div className="members">{GROUP_AGENTS.map((agent) => {
        const Icon = roles[agent.id];
        const checked = groupActiveAgents.includes(agent.id);
        return <button key={agent.id} disabled={running} title={tr(agent.role)} aria-pressed={checked}
          className={agent.id === speaker ? 'speaking' : ''} onClick={() => toggleGroupAgent(agent.id)}>
          <Icon/><span>{tr(agent.name)}</span>{checked && <Check size={14}/>}
        </button>;
      })}</div>
    </div>
    <Conversation>
      {!groupMessages.length && <div className="empty">
        <h3>{tr('从一个议题开始')}</h3>
        {STARTER_TOPICS.map((item) => <button key={item.title} className="outline"
          onClick={() => void start({ type: 'send', text: item.prompt })}>{tr(item.title)}<ArrowUpRight/></button>)}
      </div>}
      {groupMessages.map((message) => message.senderType === 'user' ? <div key={message.id} className="bubble">{message.content}</div>
        : <article className="response" key={message.id}><header className="tools"><strong>{tr(message.senderName || '')}</strong>
          <small>{tr(message.senderRole || '')}</small></header><Markdown text={message.content || tr('正在思考…')}/></article>)}
    </Conversation>
    <div className="column dock">
      {!!groupMessages.length && <div className="tools round-actions">
        <button className="quiet" disabled={running} onClick={() => void start({ type: 'continue' })}>{tr('继续讨论一轮')}</button>
        <button className="quiet" disabled={running || groupMessages.length < 2} onClick={() => void start({ type: 'summary' })}>{tr('汇总共识')}</button>
      </div>}
      <div className="composer tools"><textarea aria-label={tr('群聊消息')} value={input} placeholder={tr('抛出一个问题，或 @架构师…')}
        onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
        }}/>
        <button className="send" disabled={!running && !input.trim()} aria-label={running ? tr('停止') : tr('发送')}
          onClick={() => { if (running) { stop(); setSpeaker(null); } else send(); }}>
          {running ? <Square/> : <ArrowUp/>}
        </button>
      </div>
    </div>
  </div>;
}

const oauth: Record<string, string> = { drive: 'drive', notebooklm: 'notebook', colab: 'colab' };
const probes: Record<string, string> = {
  drive: 'drive_space', notebooklm: 'list_notebooks', colab: 'list_runtime_specs',
  gemini: 'account_quota', 'ai-studio': 'api_models', youtube: 'youtube_info',
};

export function Perks({ fill }: { fill: (text: string) => void }) {
  const tr = useTranslate();
  const locale = useLocale();
  const { perkUsage, integrations, detectedEngines, openSettingsModal } = useHub();
  const account = useAccount();
  const now = useHubTime(60000);
  const [filter, setFilter] = useState('全部');
  const [connected, setConnected] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [report, setReport] = useState<Record<string, string>>({});
  const categories = ['全部', ...new Set(GOOGLE_PERKS.map(item => item.category))];
  const hasKey = Boolean(integrations.gemini.enabled && integrations.gemini.apiKey);
  const enabled = integrations.mcpServers.filter(server => server.enabled);
  useEffect(() => {
    void window.electronAPI?.googleConnection('status').then(result => setConnected(result.services || []));
  }, []);
  const check = async (id: string, action: 'connect' | 'disconnect' | 'test') => {
    setBusy(id);
    try {
      if (action !== 'test') {
        const result = await window.electronAPI?.googleConnection(action, oauth[id]);
        if (!result?.ok) throw new Error(result?.error || tr('请使用桌面版'));
        setConnected(result.services || []);
        setReport(prev => ({ ...prev, [id]: '' }));
        if (action === 'disconnect' || !result.services?.includes(oauth[id])) return;
      }
      const args = id === 'youtube' ? { url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' } : {};
      const catalog = action === 'test' && oauth[id] && !connected.includes(oauth[id]);
      const operation = catalog ? 'list_' + oauth[id] + '_tools' : probes[id];
      const result = await googleTool(operation, args, integrations, true);
      if (!result.ok) throw new Error(result.summary);
      setReport(prev => ({ ...prev, [id]: (catalog ? '' : tr('已验证 ·') + ' ') + result.summary }));
    } catch (error) {
      setReport(prev => ({ ...prev, [id]: tr('未通过 ·') + ' ' + (error instanceof Error ? error.message : tr('服务不可用')) }));
    } finally { setBusy(''); }
  };
  const state = (id: string) => {
    if (oauth[id]) return connected.includes(oauth[id]) ? tr('已授权') : tr('需授权');
    if (id === 'gemini') return account.signedIn ? tr('Antigravity 已登录') : hasKey ? tr('已配置 API') : tr('待连接');
    if (id === 'local-dev') return detectedEngines?.agy.installed ? tr('已安装') : tr('未检测到');
    if (id === 'mcp') return enabled.length ? enabled.length + ' ' + tr('个已启用') : tr('未配置');
    if (id === 'youtube') return hasKey ? tr('公开信息 + API') : tr('仅公开信息');
    return hasKey ? tr('已配置 API') : tr('需 API Key');
  };
  return <div className="scroll"><div className="page">
    <PageTitle title={tr('权益中心')} description={tr('只统计成功的实际调用，不含连接测试、本地笔记本和网页访问。')}>
      <button className="outline" onClick={() => openSettingsModal('gemini')}>{tr('配置 API')}<ArrowUpRight/></button>
    </PageTitle>
    <div className="tabs">{categories.map(category => <button key={category}
      className={category === filter ? 'selected' : ''} onClick={() => setFilter(category)}>{tr(category)}</button>)}</div>
    <div className="grid">{GOOGLE_PERKS.filter(item => filter === '全部' || item.category === filter).map(item => {
      const { id } = item;
      const Icon = resolveIcon(item.icon);
      const linked = connected.includes(oauth[id]);
      const setting = id === 'mcp' ? 'mcp' : id === 'local-dev' ? 'desktop' : 'gemini';
      const usage = perkUsage[id];
      return <article className="tile service" key={id}>
        <div className="row"><Icon size={24}/><small className="service-state">{state(id)}</small></div>
        <h3>{tr(item.name)}</h3><p>{tr(item.description)}</p>
        <small>{tr('成功')} {usage?.count || 0} {tr('次')}{usage?.lastUsedAt && now ? ' · ' + formatRelativeTime(usage.lastUsedAt, now, locale) : ''}</small>
        {report[id] && <small className="service-report" role="status">{report[id]}</small>}
        <div className="row">
          <button className="outline" onClick={() => fill(item.suggestedPrompt)}>{tr('在对话中使用')}</button>
          {probes[id] && (id !== 'drive' || linked) && <button disabled={!!busy} onClick={() => void check(id, 'test')}>
            {busy === id ? tr('验证中') : oauth[id] && !linked ? tr('查服务') : tr('测试')}</button>}
          {oauth[id] ? <button disabled={!!busy} onClick={() => void check(id, linked ? 'disconnect' : 'connect')}>
            {linked ? tr('断开') : tr('连接')}</button> : id !== 'youtube' && <button className="quiet" onClick={() => openSettingsModal(setting)}>{tr('配置')}</button>}
        </div>
      </article>;
    })}</div>
    <p className="connection-tip">{tr('连接 Drive、Notebook 或 Colab：在 Google Cloud 启用对应 API，选择桌面应用 OAuth 客户端 JSON，在系统浏览器完成一次账号授权。之后工具直接请求服务。断开将移除本机授权记录。')}</p>
  </div></div>;
}

const schedules = { manual: '手动', daily: '每日', weekly: '每周' };

export function Tasks({ runTask }: { runTask: (prompt: string, id: string) => void }) {
  const locale = useLocale();
  const tr = useTranslate();
  const { automations, addAutomatedTask, deleteAutomatedTask, toggleAutomatedTask } = useHub();
  const [editing, setEditing] = useState(false);
  const now = useHubTime(60_000);
  return <div className="scroll"><div className="page">
    <PageTitle title={tr('自动化任务')} description={tr('保存常用指令，按计划一键发起对话。')}>
      <button className="primary" onClick={() => setEditing(true)}><Plus/>{tr('新建任务')}</button>
    </PageTitle>
    {!automations.length && <div className="empty">{tr('暂无任务')}</div>}
    {automations.map((task) => <article key={task.id} className="tile task">
      <div className="row">
        <small className="tools"><Clock3 size={15}/>{tr(schedules[task.schedule])} · {task.lastRunAt && now ? formatRelativeTime(task.lastRunAt, now, locale) : tr('尚未运行')}</small>
        <Toggle label={tr('启用任务')} checked={task.enabled} change={() => toggleAutomatedTask(task.id)}/>
      </div>
      <h3>{task.id.startsWith('auto-') ? tr(task.title) : task.title}</h3><p>{task.id.startsWith('auto-') ? tr(task.description) : task.description}</p>
      <div className="row">
        <button disabled={!task.enabled} className="outline" onClick={() => runTask(task.prompt, task.id)}><Play size={15}/>{tr('运行任务')}</button>
        <IconButton label={tr('删除任务')} onClick={() => { if (confirm(tr('删除此任务？'))) deleteAutomatedTask(task.id); }}><Trash2/></IconButton>
      </div>
    </article>)}
    {editing && <Modal title={tr('新建任务')} close={() => setEditing(false)}>
      <form className="fields" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const title = String(values.get('title')).trim();
        const prompt = String(values.get('prompt')).trim();
        if (!title || !prompt) return toast.error(tr('请填写名称和指令'));
        addAutomatedTask({ title, prompt, description: String(values.get('description')).trim() || prompt,
          schedule: values.get('schedule') as AutomatedTask['schedule'], enabled: true });
        setEditing(false);
      }}>
        <label>{tr('任务名称')}<input required name="title"/></label><label>{tr('简介')}<input name="description"/></label>
        <label>{tr('执行指令')}<textarea required rows={4} name="prompt"/></label>
        <label>{tr('计划')}<select name="schedule">{Object.entries(schedules).map(([key, label]) => <option key={key} value={key}>{tr(label)}</option>)}</select></label>
        <button className="primary">{tr('创建任务')}</button>
      </form>
    </Modal>}
  </div></div>;
}
