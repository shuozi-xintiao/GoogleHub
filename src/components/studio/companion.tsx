import { useTranslate } from '@/lib/locale';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  ChevronRight, CodeXml, Copy, Download, File, FileCode2, Folder, FolderOpen, FolderTree,
  Globe, Maximize2, Minimize2, MonitorPlay, RefreshCw, Save, X,
} from 'lucide-react';
import { subscribeLiveCode, type LiveEvent } from '@/lib/agent/live-code';
import { toast } from 'sonner';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { listWorkspaceFiles, readWorkspaceFile, writeWorkspaceFile } from '@/lib/desktop-bridge';
import { downloadTextFile } from '@/lib/storage-io';
import type { ElectronFsResult } from '@/types/electron';
import { copy, folderName, IconButton } from './common';
import { Preview, renderable, Websites } from './preview';

const Editor = dynamic(() => import('./editor'), { ssr: false, loading: () => <small>…</small> });
const tabs = [
  ['code', '代码', CodeXml], ['preview', '预览', MonitorPlay], ['web', '网页', Globe],
] as const;

interface DiskFile {
  path: string;
  cwd: string;
  original: string;
  text: string;
}

function Directory({ cwd, path, current, refresh, open }: {
  cwd: string; path: string; current: string; refresh: number; open: (path: string) => void;
}) {
  const tr = useTranslate();
  const [listing, setListing] = useState<ElectronFsResult>();
  const [expanded, setExpanded] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void listWorkspaceFiles({ cwd, dirPath: path, editor: true })
      .then(result => { if (active) setListing(result); })
      .catch(() => { if (active) setListing({ ok: false, error: tr('目录读取失败') }); });
    return () => { active = false; };
  }, [cwd, path, refresh, tr]);
  if (!listing?.entries?.length) return <small>{!listing ? tr('加载中…') : listing.error || tr('空目录')}</small>;
  return listing.entries.map(entry => {
    const target = path ? path + '/' + entry.name : entry.name;
    const visible = expanded.includes(target);
    const toggle = () => setExpanded(value => visible ? value.filter(name => name !== target) : [...value, target]);
    return <div key={target}>
      <button title={target} aria-expanded={entry.isDir ? visible : undefined}
        className={current === target ? 'selected' : ''} onClick={() => entry.isDir ? toggle() : open(target)}>
        {entry.isDir ? <><ChevronRight size={12}/>{visible ? <FolderOpen/> : <Folder/>}</> : <File size={15}/>}
        <span>{entry.name}</span>
      </button>
      {visible && <div className="branch">
        <Directory cwd={cwd} path={target} current={current} open={open} refresh={refresh}/>
      </div>}
    </div>;
  });
}

const normalize = (value: string) => value.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const template = '<!doctype html>\n<html lang="zh-CN">\n<head>\n  <meta charset="UTF-8">\n  <title>预览</title>\n</head>\n<body>\n  <h1>Hello, world!</h1>\n</body>\n</html>';

export function Companion({ openFolder }: { openFolder: () => void }) {
  const tr = useTranslate();
  const { companionOpen, companionTab: tab, snippet, activeWorkspace: cwd, permissionMode,
    closeCompanion, showPanel, openSnippet } = useHub();
  const [file, setFile] = useState<DiskFile>();
  const [tree, setTree] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [server, setServer] = useState('');
  const [serverSource, setServerSource] = useState('');
  const [full, setFull] = useState(false);
  const [width, setWidth] = useState<number>();
  const request = useRef(0);
  const panel = useRef<HTMLElement>(null);
  const following = useRef('');
  const paused = useRef('');
  const autoSnippet = useRef<typeof snippet>(null);
  const [live, setLive] = useState(false);
  const [changed, setChanged] = useState<string[]>([]);
  const [entry, setEntry] = useState<{ path: string; content: string }>();
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  const [managed, setManaged] = useState(false);
  const previewId = useRef(0);
  const active = file?.cwd === cwd ? file : undefined;
  const dirty = !!file && file.text !== normalize(file.original);
  const current = snippet ? undefined : active;
  const name = snippet ? tr('片段.') + (snippet.language || 'txt') : current?.path || '';
  const text = snippet?.text ?? current?.text ?? '';
  const extension = name.split('.').pop()?.toLowerCase() || '';
  const readonly = live || (!snippet && permissionMode === 'readonly');
  const showTree = !!cwd && (tree || !name);

  const load = useCallback(async (path: string, auto = false) => {
    if (!cwd) return;
    const identifier = ++request.current;
    try {
      const result = await readWorkspaceFile({ cwd, filePath: path, editor: true });
      if (request.current !== identifier || useHub.getState().activeWorkspace !== cwd) return;
      if (!result.ok || result.content === undefined) throw new Error(result.error);
      const original = result.content;
      setFile(previous => auto && previous && previous.text !== normalize(previous.original)
        ? previous : { cwd, path, original, text: normalize(original) });
      if (!auto) {
        setTree((panel.current?.clientWidth ?? 0) > 565);
        setServer('');
        useHub.setState({ snippet: null, companionTab: 'code' });
      }
    } catch (error) {
      if (!auto) toast.error(error instanceof Error ? error.message : tr('文件读取失败'));
    }
  }, [cwd, tr]);

  const save = useCallback(async () => {
    if (live) return;
    if (snippet) {
      downloadTextFile(name, snippet.text, 'text/plain');
      return;
    }
    if (!current || !dirty || readonly) return;
    const bom = current.original.startsWith('\uFEFF') ? '\uFEFF' : '';
    const content = bom + (current.original.includes('\r\n') ? current.text.replace(/\n/g, '\r\n') : current.text);
    try {
      const result = await writeWorkspaceFile({ cwd, filePath: current.path, original: current.original, content });
      if (!result.ok) throw new Error(result.error);
      setFile(previous => previous?.path === current.path && previous.cwd === cwd ? { ...previous, original: content } : previous);
      toast.success(tr('已保存') + ' ' + current.path);
    } catch (error) { toast.error(error instanceof Error ? error.message : tr('保存失败')); }
  }, [current, cwd, dirty, live, name, readonly, snippet, tr]);

  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);

  const pause = () => {
    paused.current = following.current;
    previewId.current++;
    setLive(false);
    setStarting(false);
  };
  const stopServer = () => {
    previewId.current++;
    void window.electronAPI?.stopPreview();
    setServer('');
    setManaged(false);
    setStarting(false);
  };
  const closeFollow = useEffectEvent(() => {
    pause();
    stopServer();
    setProblem('');
  });
  useEffect(() => useHub.subscribe((next, previous) => {
    if (previous.companionOpen && !next.companionOpen) closeFollow();
    if (next.activeWorkspace !== previous.activeWorkspace) {
      closeFollow();
      setEntry(undefined);
      setChanged([]);
    }
  }), []);
  useEffect(() => {
    const version = previewId;
    return () => {
      version.current++;
      void window.electronAPI?.stopPreview();
    };
  }, [cwd]);

  const prepare = async (paths: string[], automatic = false) => {
    const api = window.electronAPI;
    if (!api || !cwd) return;
    const token = ++previewId.current;
    setProblem('');
    setStarting(true);
    setEntry(undefined);
    setServer('');
    const result = await api.previewProject({ cwd, paths, readonly: permissionMode === 'readonly' })
      .catch(() => ({ kind: 'error' as const, error: tr('启动项目失败') }));
    if (token !== previewId.current || cwd !== useHub.getState().activeWorkspace) return;
    setStarting(false);
    if (result.kind === 'none') {
      if (!automatic) setProblem(tr('没有找到网页入口。请打开 HTML 文件或选择前端项目。'));
      return;
    }
    if (result.kind === 'server') {
      setManaged(true);
      setServerSource(paths.at(-1) ?? '');
      setServer(result.url);
    }
    if (result.kind === 'file') setEntry(result);
    if (result.kind === 'error') {
      setManaged(false);
      setProblem(result.error);
    }
    showPanel('preview');
  };

  const receive = useEffectEvent((event: LiveEvent) => {
    const { id, source, paths, phase } = event;
    const state = useHub.getState();
    if (cwd !== event.cwd || id === paused.current) return;
    if (dirty || (state.snippet && state.snippet !== autoSnippet.current)) {
      paused.current = id;
      setLive(false);
      return;
    }
    if (phase === 'writing') {
      if (following.current === id && (!state.companionOpen || state.companionTab !== 'code')) {
        paused.current = id;
        setLive(false);
        return;
      }
      following.current = id;
      previewId.current++;
      request.current++;
      setProblem('');
      setStarting(false);
      setEntry(undefined);
      setTree(false);
      setLive(true);
      setChanged(paths);
      autoSnippet.current = source.path ? null : { text: source.content, language: source.language ?? 'txt' };
      if (source.path) setFile({ cwd, path: source.path, original: source.content, text: normalize(source.content) });
      useHub.setState({ companionOpen: true, companionTab: 'code', snippet: autoSnippet.current });
      return;
    }
    if (following.current !== id) return;
    setLive(false);
    setRefresh(value => value + 1);
    if (phase !== 'complete' || !state.companionOpen || state.companionTab !== 'code') return;
    if (!source.path) {
      if (renderable(source.language ?? '')) showPanel('preview');
    } else if (paths.some(path => /\.(html?|svg|md|markdown|[cm]?[jt]sx?|css|less|s[ac]ss|vue|svelte|astro)$/i.test(path))) {
      void prepare(paths, true);
    }
  });
  useEffect(() => subscribeLiveCode(event => receive(event)), []);

  if (!companionOpen) return null;
  const choose = (path: string) => {
    if (dirty && !confirm(tr('放弃') + ' ' + file?.path + ' ' + tr('中未保存的修改？'))) return;
    pause();
    setEntry(undefined);
    setProblem('');
    void load(path);
  };
  const reload = () => {
    setRefresh(value => value + 1);
    if (current) choose(current.path);
  };
  const view = (value: typeof tab) => {
    pause();
    showPanel(value);
    if (value !== 'preview') return;
    if (snippet || (dirty && renderable(extension)) || !cwd) {
      setEntry(undefined);
      setServer('');
      setProblem('');
    } else {
      void prepare(current ? [current.path] : []);
    }
  };
  const selectedEntry = snippet ? undefined : entry;
  const previewPath = selectedEntry?.path || current?.path || '';
  const canPreview = renderable(extension) || (!!current && /^(?:[cm]?[jt]sx?|css|less|s[ac]ss|svelte|astro|vue)$/.test(extension));
  const resize = (next: number) => setWidth(Math.max(336, Math.min(next, (panel.current?.parentElement?.clientWidth ?? 960) - 355)));

  return <aside ref={panel} aria-label={tr('开发工作台')} className={'companion' + (full ? ' expanded' : '')}
    style={width && !full ? { width } : undefined}
    onKeyDown={event => {
      if (tab === 'code' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    }}>
    {!full && <div className="splitter" role="separator" aria-label={tr('调整面板宽度')} aria-orientation="vertical"
      tabIndex={0} aria-valuenow={width ?? 500} aria-valuemin={336} aria-valuemax={window.innerWidth}
      onDoubleClick={() => setWidth(undefined)}
      onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(window.innerWidth - event.clientX);
      }}
      onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft')
          resize((panel.current?.offsetWidth ?? 500) + (event.key === 'ArrowLeft' ? 24 : -24));
      }}/>}
    <header className="panel-head">
      <div className="panel-tabs">
        {tabs.map(([value, label, Icon]) => <button key={value} aria-pressed={value === tab} onClick={() => view(value)}>
          <Icon size={15}/>{tr(label)}
        </button>)}
      </div>
      <div className="flex-space"/>
      <IconButton label={full ? tr('恢复分栏') : tr('展开面板')} onClick={() => setFull(!full)}>{full ? <Minimize2/> : <Maximize2/>}</IconButton>
      <IconButton label={tr('关闭面板')} onClick={closeCompanion}><X/></IconButton>
    </header>
    {(live || starting || managed || (changed.length > 0 && !snippet)) && <div className="follow-bar">
      <span className={live || starting ? 'streaming' : ''}>{live ? tr('正在写入') : starting ? tr('正在启动预览') : changed.length ? tr('本轮修改') : tr('服务运行中')}</span>
      {changed.length > 0 && <select aria-label={tr('本轮修改文件')} value={current?.path ?? ''} onChange={event => choose(event.target.value)}>
        {changed.map(path => <option key={path} value={path}>{path}</option>)}
      </select>}
      {live && <button onClick={pause}>{tr('暂停跟随')}</button>}
      {managed && <button onClick={() => { stopServer(); showPanel('code'); }}>{tr('停止服务')}</button>}
    </div>}
    {tab === 'web' ? <Websites/> : tab === 'preview' ?
      starting ? <div className="panel-empty">{tr('正在准备项目预览…')}</div> :
      problem ? <div className="panel-empty"><p>{problem}</p><button className="outline" onClick={() => view('preview')}>{tr('重新检测')}</button></div> :
      <Preview key={server + previewPath} extension={selectedEntry ? previewPath.split('.').pop()!.toLowerCase() : extension}
        text={selectedEntry?.content ?? text} path={previewPath} cwd={cwd}
        url={serverSource === name ? server : ''} connect={url => { if (managed) stopServer(); setServerSource(name); setServer(url); }}/> :
      <>
        <div className="panel-line">
          <IconButton label={tr('文件树')} active={showTree} onClick={() => cwd ? setTree(!tree) : openFolder()}><FolderTree/></IconButton>
          <button className="folder-name" title={cwd || tr('选择工作区')} onClick={openFolder}>{folderName(cwd) || tr('选择工作区')}</button>
          <div className="flex-space"/>
          {snippet && <button onClick={() => useHub.setState({ snippet: null })}>{tr('返回项目')}</button>}
          <IconButton label={tr('刷新项目')} onClick={reload}><RefreshCw/></IconButton>
        </div>
        <div className="project">
          {showTree && <div key={cwd} className={'tree' + (name ? '' : ' only')}>
            <Directory cwd={cwd} path="" current={current?.path || ''} refresh={refresh} open={choose}/>
          </div>}
          {name ? <div className="document">
            <div className="panel-line">
              <FileCode2 size={16}/><strong title={name}>{current && dirty ? '● ' : ''}{name}</strong>
              <div className="flex-space"/>
              {canPreview && <IconButton label={tr('预览文件')} onClick={() => view('preview')}><MonitorPlay/></IconButton>}
              <IconButton label={tr('复制全部')} onClick={() => void copy(text)}><Copy/></IconButton>
              {readonly ? <small>{tr('只读')}</small> : <button className="icon" disabled={!snippet && !dirty}
                aria-label={snippet ? tr('下载片段') : tr('保存文件')} title={snippet ? tr('下载片段') : tr('保存文件 · Ctrl S')} onClick={save}>
                {snippet ? <Download/> : <Save/>}
              </button>}
            </div>
            <Editor key={name} extension={extension} text={text} readonly={readonly} follow={live}
              change={value => {
                if (live) return;
                if (snippet) useHub.setState({ snippet: { ...snippet, text: value } });
                else setFile(previous => previous && { ...previous, text: value });
              }}/>
            <footer><span>{extension.toUpperCase() || 'TEXT'}</span><span>UTF-8</span><span>{text.split('\n').length} {tr('行')}</span></footer>
          </div> : !cwd && <div className="panel-empty">
            <FolderOpen/><h3>{tr('打开一个项目')}</h3><p>{tr('选择工作区浏览和编辑文件，或从对话中的代码块打开片段。')}</p>
            <button className="primary" onClick={openFolder}><FolderOpen/>{tr('选择工作区')}</button>
            <button className="quiet" onClick={() => openSnippet(template, 'html', false)}>{tr('新建 HTML 草稿')}</button>
          </div>}
        </div>
      </>}
  </aside>;
}
