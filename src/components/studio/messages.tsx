import { useTranslate } from '@/lib/locale';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUpRight, Check, ChevronRight, Copy, Download, PanelRightOpen, FileCode2, Layers3, Play, Sparkles } from 'lucide-react';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import type { AgentArtifact, ChatMessage } from '@/types';
import { downloadTextFile } from '@/lib/storage-io';
import { openExternalUrl, runLocalCli } from '@/lib/desktop-bridge';
import { isSafeHttpUrl } from '@/lib/utils';
import { useDesktop } from '@/hooks/use-desktop';
import { Brand, copy, IconButton, PageTitle } from './common';

function Code({ className, children }: ComponentProps<'code'>) {
  const tr = useTranslate();
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const desktop = useDesktop();
  const language = className?.replace('language-', '') ?? '';
  const text = String(children).trimEnd();
  const { permissionMode, activeWorkspace, openSnippet } = useHub();
  if (!language && !String(children).includes('\n')) return <code>{children}</code>;
  const run = async () => {
    if (!confirm(tr('在本地终端运行以下命令？') + text)) return;
    setBusy(true);
    try {
      const result = await runLocalCli({ command: text, cwd: activeWorkspace });
      setOutput([result.stdout, result.stderr, result.error].filter(Boolean).join('\n') || tr('执行完成'));
    } catch (error) {
      setOutput(String(error));
    } finally { setBusy(false); }
  };
  return <section className="code">
    <div className="tools"><small>{language || 'TEXT'}</small><div className="flex-space"/>
      {desktop && permissionMode !== 'readonly' && /^(sh|bash|shell|zsh|powershell|ps1|cmd)$/.test(language) &&
        <button disabled={busy} onClick={run}><Play size={14}/>{busy ? tr('运行中') : tr('运行')}</button>}
      <IconButton label={tr('在右侧打开代码')} onClick={() => openSnippet(text, language, false)}><PanelRightOpen/></IconButton>
      {/^(html?|svg|md|markdown)$/i.test(language) &&
        <button onClick={() => openSnippet(text, language, true)}><Play size={14}/>{tr('预览')}</button>}
      <IconButton label={tr('复制代码')} onClick={() => void copy(text)}><Copy/></IconButton>
    </div>
    <pre>{text}</pre>{output && <pre className="output">{output}</pre>}
  </section>;
}

export function Markdown({ text }: { text: string }) {
  return <div className="prose"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{
    pre: ({ children }) => <>{children}</>, code: Code,
    a: ({ href, children }) => <a href={href} onClick={(event) => {
      event.preventDefault();
      if (href) void openExternalUrl(href);
    }}>{children}</a>,
  }}>{text}</ReactMarkdown></div>;
}

function Artifact({ item }: { item: AgentArtifact }) {
  const tr = useTranslate();
  const open = useHub((state) => state.openCompanion);
  if (item.type === 'image') return <section className="piece">
    <div className="photo" role="img" aria-label={item.prompt} style={{ backgroundImage: 'url("' + item.dataUrl + '")' }}/>
    <div className="row"><span>{item.prompt}</span><a className="icon" title={tr('下载图片')} href={item.dataUrl}
      download={item.id + '.' + (item.mimeType?.split('/')[1] || 'png')}><Download/></a></div>
  </section>;
  if (item.type === 'notebook') return <section className="piece">
    <FileCode2/><strong>{item.title}</strong><small>{item.filename} · {item.cellCount} {tr('个单元格')}</small>
    <button className="outline" onClick={() => downloadTextFile(item.filename, item.ipynbJson, 'application/json')}>
      <Download/>{tr('下载笔记本')}</button>
  </section>;
  return <section className="piece">
    {item.type === 'youtube-card' ? <Play/> : <Sparkles/>}
    <strong>{item.title}</strong>
    {item.type === 'perk-handoff' && item.prompt && <button onClick={() => void copy(item.prompt!)}><Copy/>{tr('复制提示词')}</button>}
    <button className="outline" disabled={!isSafeHttpUrl(item.url)} onClick={() => open(item.url, item.title)}>
      {item.type === 'youtube-card' ? tr('侧栏观看') : item.actionLabel}<ArrowUpRight/>
    </button>
  </section>;
}

export function Library() {
  const tr = useTranslate();
  const { sessions, selectSession } = useHub();
  const items = sessions.flatMap((session) => session.messages.flatMap((message) =>
    (message.artifacts ?? []).map((item) => ({ session, item, date: message.createdAt }))))
    .sort((first, second) => second.date.localeCompare(first.date));
  return <div className="scroll"><div className="page">
    <PageTitle title={tr('作品库')} description={tr('来自对话的图片、笔记本与链接 ·') + ' ' + items.length + ' ' + tr('项')}/>
    {!items.length && <div className="empty"><Layers3 size={38}/><h3>{tr('还没有作品')}</h3>
      <p>{tr('生成图片、视频卡片或云端笔记本后，在这里查看。')}</p>
      <button className="primary" onClick={() => selectSession(null)}>{tr('开始创作')}</button></div>}
    <div className="grid">{items.map(({ session, item }) => <div className="collection" key={item.id}>
      <Artifact item={item}/><button className="quiet" onClick={() => selectSession(session.id)}><ArrowUpRight size={14}/>{session.title}</button>
    </div>)}</div>
  </div></div>;
}

export function Conversation({ children }: { children: ReactNode }) {
  const end = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (follow.current) end.current?.scrollIntoView({ block: 'end' });
  }, [children]);
  return <div className="scroll" onScroll={({ currentTarget }) => {
    follow.current = currentTarget.scrollHeight - currentTarget.clientHeight - currentTarget.scrollTop < 100;
  }}><div className="column thread">{children}<div ref={end}/></div></div>;
}

export function Thread({ messages, children }: { messages: ChatMessage[]; children: ReactNode }) {
  const tr = useTranslate();
  const openSettings = useHub((state) => state.openSettingsModal);
  return <>
    <Conversation>{messages.map((message) => message.role === 'user'
      ? <div key={message.id} className="bubble">{message.content}</div>
      : <article key={message.id} className="response">
        <header className="tools"><Brand/><strong>GoogleHub</strong><small>{message.model}</small>
          <IconButton label={tr('复制回复')} onClick={() => void copy(message.content)}><Copy/></IconButton>
        </header>
        {!!message.steps?.length && <details className="steps">
          <summary><ChevronRight/>{tr('工具调用 ·')} {message.steps.length}</summary>
          {message.steps.map((step) => <div key={step.id}>
            <strong>{step.status === 'running' ? <span className="live-pulse"><Brand/></span> : step.status === 'done' ? <Check/> : '!'} {step.title}</strong>
            <p>{step.summary}</p>{step.detail && <pre>{step.detail}</pre>}
          </div>)}
        </details>}
        {!!message.artifacts?.length && <div className="grid">{message.artifacts.map((item) => <Artifact key={item.id} item={item}/>)}</div>}
        {message.content ? <Markdown text={message.content}/> : <small className="busy"><span className="live-pulse"><Brand/></span>{tr('正在思考…')}</small>}
        {message.content.includes('尚未配置 **Gemini API Key') &&
          <button className="outline" onClick={() => openSettings()}>{tr('配置 API Key')} <ArrowUpRight/></button>}
      </article>)}</Conversation>
    <div className="column dock">{children}</div>
  </>;
}
