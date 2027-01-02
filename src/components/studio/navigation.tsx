import { StarGift } from './star-gift';
import { useTranslate } from '@/lib/locale';
import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown, Copy, FolderOpen, History, MessageSquare,
  Minus, Moon, PanelLeft, PanelRight, Pin, PinOff, SquarePen, Search, Settings,
  Square, Sun, Trash2, X, CornerDownLeft, Command, ChevronRight,
} from 'lucide-react';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { useDesktop } from '@/hooks/use-desktop';
import { GOOGLE_PERKS, SLASH_INTENTS } from '@/data/google-perks';
import { AccountBadge } from './account';
import { Brand, IconButton, Modal, folderName, newChat, pages } from './common';

const destinations = ['group', 'perks', 'automations', 'artifacts'] as const;

export function Sidebar({ openFolder }: { openFolder: () => void }) {
  const tr = useTranslate();
  const { activeNav, setActiveNav, sessions, activeSessionId, selectSession, togglePinSession,
    deleteSession, setCommandPaletteOpen, activeWorkspace, openSettingsModal, sidebarCollapsed,
    setSidebarCollapsed } = useHub();
  const ordered = [...sessions].sort((first, second) =>
    Number(!!second.pinned) - Number(!!first.pinned) || second.updatedAt.localeCompare(first.updatedAt));
  const mac = useDesktop() && window.electronAPI?.platform === 'darwin';

  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 820px)');
    const adapt = () => setSidebarCollapsed(narrow.matches);
    adapt();
    narrow.addEventListener('change', adapt);
    const handleKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.isComposing) return;
      const key = event.key.toLowerCase();
      if (!['k', 'n', ','].includes(key)) return;
      event.preventDefault();
      const store = useHub.getState();
      if (store.commandPaletteOpen) {
        store.setCommandPaletteOpen(false);
        if (key === 'k') return;
      } else if (document.querySelector('dialog[open]')) return;
      if (key === 'n') newChat();
      if (key === 'k') store.setCommandPaletteOpen(true);
      if (key === ',') store.openSettingsModal();
    };
    window.addEventListener('keydown', handleKey);
    const api = window.electronAPI;
    const unsubscribe = api?.onNewChat(newChat);
    const offPerks = api?.onOpenPerks(() => setActiveNav('perks'));
    return () => {
      narrow.removeEventListener('change', adapt);
      window.removeEventListener('keydown', handleKey);
      unsubscribe?.();
      offPerks?.();
    };
  }, [setActiveNav, setSidebarCollapsed]);

  return <aside className={'rail' + (mac ? ' mac' : '')} onClick={(event) => {
    if (window.innerWidth <= 820 && (event.target as Element).closest('nav button, .history button')) setSidebarCollapsed(true);
  }}>
    <header className="identity"><button onClick={() => setActiveNav('chat')} title="GoogleHub"><Brand/><strong>GoogleHub</strong></button>
      <IconButton label={sidebarCollapsed ? tr('展开侧栏') : tr('收起侧栏')} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}><PanelLeft/></IconButton>
    </header>
    <nav>
      <button className={'create' + (activeNav === 'chat' && !activeSessionId ? ' selected' : '')} onClick={newChat} title={tr('新建对话')}><SquarePen/><span>{tr('新建对话')}</span><kbd>Ctrl N</kbd></button>
      <button title={tr('搜索与指令')} onClick={() => setCommandPaletteOpen(true)}><Search/><span>{tr('搜索')}</span><kbd>Ctrl K</kbd></button>
      {destinations.map((key) => {
        const { icon: Icon, name } = pages[key];
        return <button key={key} title={name} className={activeNav === key ? 'selected' : ''} onClick={() => setActiveNav(key)}>
          <Icon/><span>{tr(name)}</span></button>;
      })}
    </nav>
    <div className="recents">
      <div className="row caption">{tr('最近对话')}<History size={14}/></div>
      {!ordered.length && <p className="empty-history">{tr('还没有对话记录')}</p>}
      {ordered.map((session) => <div key={session.id} className={'history' + (session.id === activeSessionId && activeNav === 'chat' ? ' selected' : '')}>
        <button title={session.title} onClick={() => selectSession(session.id)}>
          {session.pinned ? <Pin size={15}/> : <MessageSquare size={15}/>}<span>{session.title}</span>
        </button>
        <div>
          <IconButton label={session.pinned ? tr('取消置顶') : tr('置顶')} onClick={() => togglePinSession(session.id)}>
            {session.pinned ? <PinOff/> : <Pin/>}
          </IconButton>
          <IconButton label={tr('删除对话')} onClick={() => { if (confirm(tr('删除这条对话和其中的作品？'))) deleteSession(session.id); }}><Trash2/></IconButton>
        </div>
      </div>)}
    </div>
    <StarGift/>
    <nav className="rail-bottom">
      <button title={activeWorkspace || tr('选择工作区')} onClick={openFolder}><FolderOpen/><span>{folderName(activeWorkspace) || tr('选择工作区')}</span><ChevronDown size={14}/></button>
      <button title={tr('设置')} onClick={() => openSettingsModal()}><Settings/><span>{tr('设置')}</span><kbd>Ctrl ,</kbd></button>
    </nav>
  </aside>;
}

export function Topbar({ home, title }: { home: boolean; title?: string }) {
  const tr = useTranslate();
  const desktop = useDesktop();
  const [maximized, setMaximized] = useState(false);
  const { theme, toggleTheme, activeNav, setActiveNav, companionOpen, showPanel, closeCompanion } = useHub();
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    void api.windowIsMaximized().then(setMaximized);
    return api.onWindowMaximizeChange(setMaximized);
  }, []);
  const mac = desktop && window.electronAPI?.platform === 'darwin';
  return <header className="bar">
    <button onClick={() => setActiveNav('chat')}>{tr('工作台')}</button><ChevronRight size={13}/>
    <span>{activeNav === 'chat' ? home ? tr('新对话') : title : tr(pages[activeNav].name)}</span>
    <div className="tools">
      {desktop && <AccountBadge/>}
      <IconButton label={tr('切换主题')} onClick={toggleTheme}>{theme === 'dark' ? <Sun/> : <Moon/>}</IconButton>
      <IconButton label={tr('代码、预览与网页')} active={companionOpen} onClick={() => companionOpen ? closeCompanion() : showPanel()}><PanelRight/></IconButton>
      {desktop && !mac && <div className="windows">
        <IconButton label={tr('最小化')} onClick={() => void window.electronAPI?.windowMinimize()}><Minus/></IconButton>
        <IconButton label={maximized ? tr('还原') : tr('最大化')} onClick={() => void window.electronAPI?.windowToggleMaximize()}>{maximized ? <Copy/> : <Square/>}</IconButton>
        <IconButton label={tr('关闭窗口')} onClick={() => void window.electronAPI?.windowClose()}><X/></IconButton>
      </div>}
    </div>
  </header>;
}

export function Palette({ fill }: { fill: (text: string) => void }) {
  const tr = useTranslate();
  const { sessions, selectSession, openSettingsModal, setCommandPaletteOpen, setActiveNav, toggleTheme } = useHub();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const close = () => setCommandPaletteOpen(false);
  const options = [
    { label: tr('新建对话'), section: tr('操作'), action: newChat },
    { label: tr('设置'), section: tr('操作'), action: () => openSettingsModal() },
    { label: tr('切换主题'), section: tr('操作'), action: toggleTheme },
    ...destinations.map((key) => ({ label: tr(pages[key].name), section: tr('前往'), action: () => setActiveNav(key) })),
    ...sessions.map((session) => ({ label: session.title, section: tr('对话'), action: () => selectSession(session.id) })),
    ...SLASH_INTENTS.map((item) => ({ label: item.cmd + '  ' + tr(item.label), section: tr('指令'), action: () => fill(item.template) })),
    ...GOOGLE_PERKS.map((item) => ({ label: tr(item.name), section: tr('工具'), action: () => fill(item.suggestedPrompt) })),
  ].filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  const choose = (position: number) => {
    if (options[position]) {
      close();
      options[position].action();
    }
  };
  const selected = useRef<HTMLButtonElement>(null);
  useEffect(() => { selected.current?.scrollIntoView({ block: 'nearest' }); }, [index]);
  return <Modal title={tr('搜索与指令')} close={close}>
    <label className="search"><Search/><input autoFocus placeholder={tr('搜索对话、权益、指令或设置')} value={query}
      onChange={(event) => { setQuery(event.target.value); setIndex(0); }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') choose(index);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const count = options.length || 1;
          setIndex((index + count + (event.key === 'ArrowDown' ? 1 : -1)) % count);
        }
      }}/></label>
    <div className="results">
      {!options.length && <p>{tr('没有找到匹配结果')}</p>}
      {options.map((item, position) => <button key={position} ref={position === index ? selected : null}
        className={position === index ? 'selected' : ''} onClick={() => choose(position)}>
        <Command size={15}/><span>{item.label}</span><small>{item.section}</small>{position === index && <CornerDownLeft size={14}/>}
      </button>)}
    </div>
  </Modal>;
}
