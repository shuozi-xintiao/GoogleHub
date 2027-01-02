import { useTranslate } from '@/lib/locale';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUp, ChevronDown, CodeXml, FolderOpen, Image as ImageIcon, Play,
  Plus, RotateCw, ScanSearch, SlidersHorizontal, Square, WandSparkles, Zap,
} from 'lucide-react';
import { ENGINE_LABELS } from '@/types';
import { modelLabel } from '@/data/models';
import { SLASH_INTENTS, STARTER_PROMPTS } from '@/data/google-perks';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { Options } from './options';
import { Brand, IconButton, folderName } from './common';

const prompts = [
  ['图像创作', 'Nano Banana', ImageIcon, STARTER_PROMPTS[0].prompt],
  ['代码助手', 'Antigravity', CodeXml, STARTER_PROMPTS[2].prompt],
  ['视频解析', 'YouTube', Play, SLASH_INTENTS[0].template],
  ['深度调研', 'NotebookLM', ScanSearch, STARTER_PROMPTS[3].prompt],
  ['云端实验', 'Google Colab', CodeXml, STARTER_PROMPTS[1].prompt],
  ['视频创作', 'Gemini Omni', Play, SLASH_INTENTS[4].template],
  ['工具联动', 'MCP', Zap, SLASH_INTENTS[6].template],
  ['创意写作', 'Gemini', WandSparkles, '为这段文字提供三种更具画面感的开场：'],
] as const;

export function Welcome({ fill, children }: { fill: (text: string) => void; children: ReactNode }) {
  const tr = useTranslate();
  const [offset, setOffset] = useState(0);
  return <div className="welcome column">
    <div className="signature" aria-hidden><Brand/></div>
    <h1>{tr('今天想做点什么？')}</h1>
    {children}
    <div className="shortcuts">
      {prompts.slice(offset, offset + 4).map(([title, provider, Icon, prompt]) =>
        <button key={title} className="shortcut" title={provider} onClick={() => fill(tr(prompt))}>
          <Icon size={16}/>{tr(title)}
        </button>)}
      <IconButton label={tr('换一组')} onClick={() => setOffset(offset ? 0 : 4)}><RotateCw size={15}/></IconButton>
    </div>
  </div>;
}

interface ComposerProps {
  value: string;
  change: (text: string) => void;
  submit: () => void;
  running: boolean;
  stop: () => void;
  apiModel: string;
  openFolder: () => void;
}

export function Composer({ value, change, submit, running, stop, apiModel, openFolder }: ComposerProps) {
  const tr = useTranslate();
  const { engine, integrations, autoSelectPerks, setAutoSelectPerks, activeWorkspace, composerFocusNonce } = useHub();
  const [menu, setMenu] = useState('');
  const [cursor, setCursor] = useState(0);
  const editor = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(false);
  const intents = SLASH_INTENTS.filter((item) => (item.cmd + tr(item.label)).toLowerCase().includes(value.slice(1).toLowerCase()));
  const slash = menu === 'slash' && intents.length > 0;
  const show = (name: string) => {
    const bounds = root.current?.getBoundingClientRect();
    if (bounds) setAbove(bounds.top > window.innerHeight - bounds.bottom);
    setMenu(menu === name ? '' : name);
  };
  const insert = (position: number) => {
    change(intents[position].template);
    setMenu('');
    editor.current?.focus();
  };
  useEffect(() => {
    if (composerFocusNonce) editor.current?.focus();
  }, [composerFocusNonce]);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setMenu('');
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenu('');
      editor.current?.focus();
    };
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', escape);
    };
  }, [menu]);
  return <div className="composer" ref={root}>
    <textarea ref={editor} value={value} rows={3} aria-label={tr('输入消息')} placeholder={tr('描述任务，输入 / 使用指令，@ 调用权益')}
      onChange={(event) => {
        const text = event.target.value;
        change(text);
        setCursor(0);
        if (/^[/@]\S*$/.test(text)) {
          if (menu !== 'slash') show('slash');
        } else setMenu('');
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (slash && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
          event.preventDefault();
          setCursor((cursor + intents.length + (event.key === 'ArrowUp' ? -1 : 1)) % intents.length);
        }
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          if (slash) insert(cursor % intents.length);
          else if (!running) { setMenu(''); submit(); }
        }
      }}/>
    <div className="composer-actions tools">
      <IconButton label={tr('选择工作区')} onClick={() => { setMenu(''); openFolder(); }}>{activeWorkspace ? <FolderOpen/> : <Plus/>}</IconButton>
      <button className={'auto' + (autoSelectPerks ? ' enabled' : '')} aria-pressed={autoSelectPerks}
        onClick={() => setAutoSelectPerks(!autoSelectPerks)} title={tr('自动调度权益')}><Brand/><span>{tr('自动调度')}</span></button>
      {activeWorkspace && <small className="workspace-name">{folderName(activeWorkspace)}</small>}
      <div className="flex-space"/>
      <button className="engine" aria-expanded={menu === 'engine'} onClick={() => show('engine')} title={tr('引擎与模型')}>
        <span>{engine === 'gemini-api' ? modelLabel(apiModel, integrations.gemini.catalog ?? []) : ENGINE_LABELS[engine]}</span>
        <ChevronDown size={14}/>
      </button>
      <IconButton label={tr('调度与权限')} onClick={() => show('options')} active={menu === 'options'}><SlidersHorizontal/></IconButton>
      <button className="send" aria-label={running ? tr('停止') : tr('发送')} disabled={!running && !value.trim()}
        onClick={() => { setMenu(''); if (running) stop(); else submit(); }}>
        {running ? <Square fill="currentColor" size={15}/> : <ArrowUp size={22}/>}
      </button>
    </div>
    {(slash || menu === 'engine' || menu === 'options') &&
      <div key={menu} className={'flyout ' + menu + '-menu' + (above ? ' above' : '')}>
        {slash ? intents.map((item, position) => <button key={item.cmd} className={cursor === position ? 'selected' : ''}
          onClick={() => insert(position)}>{tr(item.label)}<small>{item.cmd}</small></button>)
          : <Options advanced={menu === 'options'} apiModel={apiModel}/>}
      </div>}
  </div>;
}
