'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslate } from '@/lib/locale';
import { Toaster, toast } from 'sonner';
import { DEFAULT_API_MODEL } from '@/data/models';
import { useAgentRun } from '@/hooks/use-agent-run';
import { useEngineDiscovery } from '@/hooks/use-engine-discovery';
import { useAgentStore } from '@/store/use-agent-store';
import { runChatTurn } from '@/store/chat-turn';
import { Sidebar, Topbar, Palette } from '@/components/studio/navigation';
import { Companion } from '@/components/studio/companion';
import { Composer, Welcome } from '@/components/studio/composer';
import { Thread, Library } from '@/components/studio/messages';
import { Backdrop, useWallpaper } from '@/components/studio/appearance';
import { Settings, Workspaces } from '@/components/studio/settings';
import { Group, Perks, Tasks } from '@/components/studio/views';

export default function Workspace() {
  const locale = useLocale();
  const tr = useTranslate();
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  useEngineDiscovery();
  const appearance = useWallpaper();
  const nav = useAgentStore((state) => state.activeNav);
  const theme = useAgentStore((state) => state.theme);
  const collapsed = useAgentStore((state) => state.sidebarCollapsed);
  const settings = useAgentStore((state) => state.settingsModalOpen);
  const palette = useAgentStore((state) => state.commandPaletteOpen);
  const session = useAgentStore((state) => state.sessions.find((item) => item.id === state.activeSessionId));
  const apiModel = useAgentStore((state) => state.apiModelOverride || state.integrations.gemini.defaultModel || DEFAULT_API_MODEL);
  const [input, setInput] = useState('');
  const [folders, setFolders] = useState(false);
  const { running, run, stop } = useAgentRun();
  const home = nav === 'chat' && !session?.messages.length;

  const fill = (prompt: string) => {
    const store = useAgentStore.getState();
    store.setActiveNav('chat');
    setInput(prompt);
    store.requestComposerFocus();
  };

  const send = (prompt: string, taskId?: string) => {
    if (!prompt.trim()) return;
    if (running) return toast.info(tr('请先等待当前对话结束'));
    void run(async (signal) => {
      const store = useAgentStore.getState();
      if (taskId) store.markAutomatedTaskRun(taskId);
      setInput('');
      await runChatTurn(store, prompt.trim(), apiModel, Boolean(taskId), signal);
    });
  };

  const composer = <Composer value={input} change={setInput} submit={() => send(input)} running={running}
    stop={stop} apiModel={apiModel} openFolder={() => setFolders(true)} />;
  return <div className={'studio ' + theme + (collapsed ? ' condensed' : '')}>
    <Sidebar openFolder={() => setFolders(true)} />
    <div className="stage">
      <Backdrop wallpaper={appearance.current} home={home}/>
      <Topbar home={home} title={session?.title} />
      <div className="split">
        <main className={home ? 'home' : ''}>
          {home && <Welcome fill={fill}>{composer}</Welcome>}
          {nav === 'chat' && !home && session && <Thread key={session.id} messages={session.messages}>{composer}</Thread>}
          {nav === 'group' && <Group apiModel={apiModel} />}
          {nav === 'perks' && <Perks fill={fill} />}
          {nav === 'automations' && <Tasks runTask={send} />}
          {nav === 'artifacts' && <Library />}
        </main>
        <Companion openFolder={() => setFolders(true)}/>
      </div>
    </div>
    {folders && <Workspaces close={() => setFolders(false)} />}
    {settings && <Settings appearance={appearance}/>}
    {palette && <Palette fill={fill} />}
    <Toaster theme={theme} position="bottom-right" />
  </div>;
}
