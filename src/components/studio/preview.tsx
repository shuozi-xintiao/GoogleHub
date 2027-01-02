import { useTranslate } from '@/lib/locale';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ExternalLink, FileCode2, Globe, Monitor, RefreshCw, Smartphone } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';
import { GOOGLE_PERKS } from '@/data/google-perks';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { openExternalUrl, readWorkspaceFile } from '@/lib/desktop-bridge';
import { isSafeHttpUrl } from '@/lib/utils';
import { useDesktop } from '@/hooks/use-desktop';
import { IconButton } from './common';

export const renderable = (extension: string) => /^(html?|svg|md|markdown)$/.test(extension);

const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'">`;

async function htmlDocument(text: string, path: string, cwd: string) {
  if (!cwd || !path) return policy + text;
  const document = new DOMParser().parseFromString(text, 'text/html');
  const linked = Array.from(document.querySelectorAll('link[rel="stylesheet"][href],script[src]'));
  for (const element of linked.slice(0, 20)) {
    const script = element.tagName === 'SCRIPT';
    const relative = element.getAttribute(script ? 'src' : 'href')?.split(/[?#]/)[0];
    if (!relative || /^(?:[a-z]+:|\/\/)/i.test(relative) || !/\.(css|js|mjs)$/i.test(relative)) continue;
    const filePath = relative.startsWith('/') ? relative.slice(1) : path.slice(0, path.lastIndexOf('/') + 1) + relative;
    const result = await readWorkspaceFile({ cwd, filePath, editor: true });
    if (!result.ok) continue;
    const inline = document.createElement(script ? 'script' : 'style');
    if (element.getAttribute('type') === 'module') inline.setAttribute('type', 'module');
    inline.textContent = (result.content ?? '').replace(/<\/(script|style)/gi, '<\\/$1');
    element.replaceWith(inline);
  }
  document.querySelectorAll('meta[http-equiv="refresh" i]').forEach(element => element.remove());
  document.head.insertAdjacentHTML('afterbegin', policy);
  return '<!doctype html>' + document.documentElement.outerHTML;
}

function HtmlFrame({ text, path, cwd }: { text: string; path: string; cwd: string }) {
  const tr = useTranslate();
  const [document, setDocument] = useState('');
  useEffect(() => {
    let active = true;
    void htmlDocument(text, path, cwd).then(result => {
      if (active) setDocument(result);
    }).catch(() => { if (active) toast.error(tr('预览载入失败')); });
    return () => { active = false; };
  }, [text, path, cwd, tr]);
  return <iframe className="rendered" title={tr('文件预览')} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={document}/>;
}

function LocalServer({ url }: { url: string }) {
  const tr = useTranslate();
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = host.current?.querySelector('webview');
    const fail = (event: Event) => {
      const { isMainFrame, errorCode } = event as Event & { isMainFrame: boolean; errorCode: number };
      if (isMainFrame && errorCode !== -3) setFailed(true);
    };
    element?.addEventListener('did-fail-load', fail);
    return () => element?.removeEventListener('did-fail-load', fail);
  }, []);
  return <div className="local-server" ref={host}>
    {failed ? <div className="panel-empty">
      <Monitor/><h3>{tr('暂时连不上本地服务')}</h3>
      <p>{tr('确认项目已启动、端口填写正确，再点击刷新。')}</p>
    </div> : <webview src={url} partition="hub-local-preview"/>}
  </div>;
}

export function Preview({ extension, path, text, cwd, url, connect }: {
  extension: string; path: string; text: string; cwd: string; url: string; connect: (url: string) => void;
}) {
  const tr = useTranslate();
  const [address, setAddress] = useState(url);
  const [reload, setReload] = useState(0);
  const [mobile, setMobile] = useState(false);
  const desktop = useDesktop();
  const showCode = useHub(state => state.showPanel);
  const local = () => {
    if (!address.trim()) { connect(''); return; }
    try {
      const target = new URL(/^https?:\/\//i.test(address) ? address : 'http://' + address);
      if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || target.username || target.password) throw new Error();
      connect(target.href);
      setReload(value => value + 1);
    } catch { toast.error(tr('请输入本地地址，例如 localhost:5173')); }
  };
  return <>
    <form className="panel-line" onSubmit={event => { event.preventDefault(); local(); }}>
      {url && <IconButton label={tr('返回文件预览')} onClick={() => { setAddress(''); connect(''); }}><FileCode2/></IconButton>}
      <div className="address">
        <input aria-label={tr('本地开发服务器')} placeholder={tr('自动预览 · 可选本地地址')} value={address} onChange={event => setAddress(event.target.value)}/>
        <button aria-label={tr('连接预览')} title={tr('连接预览')} type="submit"><ArrowRight size={15}/></button>
      </div>
      <IconButton label={mobile ? tr('自适应宽度') : tr('手机宽度')} active={mobile} onClick={() => setMobile(!mobile)}>
        {mobile ? <Monitor/> : <Smartphone/>}
      </IconButton>
      <IconButton label={tr('刷新预览')} onClick={() => setReload(value => value + 1)}><RefreshCw/></IconButton>
      {url && <IconButton label={tr('浏览器打开')} onClick={() => void openExternalUrl(url)}><ExternalLink/></IconButton>}
    </form>
    <div className={'preview-frame' + (mobile ? ' mobile' : '')} key={reload}>
      {url ? (desktop ? <LocalServer key={url} url={url}/> :
        <iframe title={tr('本地开发服务器')} sandbox="allow-scripts allow-forms" src={url}/>) :
        !renderable(extension) ? <div className="panel-empty">
          <Monitor/><h3>{tr('预览项目')}</h3>
          <p>{tr('打开 HTML、SVG、Markdown 或选择前端项目，工作台会自动准备预览。')}</p>
          <button className="outline" onClick={() => showCode('code')}>{tr('浏览代码')}</button>
        </div> : extension.startsWith('m') ?
        <div className="prose"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{
          a: ({ children }) => <span>{children}</span>, img: ({ alt }) => <span>{alt}</span>,
        }}>{text}</ReactMarkdown></div> : <HtmlFrame text={text} path={path} cwd={cwd}/>}
    </div>
  </>;
}

export function Websites() {
  const tr = useTranslate();
  const { companionUrl: url, companionTitle: title, openCompanion } = useHub();
  const [reload, setReload] = useState(0);
  const desktop = useDesktop();
  const valid = isSafeHttpUrl(url);
  return <>
    {valid ? <>
      <div className="panel-line">
        <button className="site-back" onClick={() => openCompanion('', '')}><Globe size={15}/>{tr('全部网站')}</button>
        <strong>{title}</strong><div className="flex-space"/>
        <IconButton label={tr('刷新网页')} onClick={() => setReload(reload + 1)}><RefreshCw/></IconButton>
        <IconButton label={tr('浏览器打开')} onClick={() => void openExternalUrl(url)}><ExternalLink/></IconButton>
      </div>
      {desktop ? <webview key={url + reload} src={url} partition="persist:google-hub"/> :
        <button className="outline" onClick={() => void openExternalUrl(url)}>{tr('在浏览器打开')}</button>}
    </> : <div className="sites">
      <h3>{tr('常用网站')}</h3>
      {GOOGLE_PERKS.filter(item => ['youtube','notebooklm','colab','drive','flow-veo','ai-studio','gemini'].includes(item.id))
        .map(item => <button key={item.id} onClick={() => openCompanion(item.officialUrl, item.shortLabel)}>
          <Globe size={17}/>{item.shortLabel}<ArrowRight size={15}/></button>)}
    </div>}
  </>;
}
