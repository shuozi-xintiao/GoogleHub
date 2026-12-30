'use client';

import * as React from 'react';
import {
  PanelLeft,
  PanelRight,
  Minus,
  Square,
  Copy,
  X,
} from 'lucide-react';
import { isElectronDesktop } from '@/lib/desktop-bridge';
import { useAgentStore } from '@/store/use-agent-store';
import { HubLogo } from '@/components/ui/hub-logo';
import { cn } from '@/lib/utils';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [desktop, setDesktop] = React.useState(false);
  const [maximized, setMaximized] = React.useState(false);

  const theme = useAgentStore((s) => s.theme);
  const sidebarCollapsed = useAgentStore((s) => s.sidebarCollapsed);
  const companionOpen = useAgentStore((s) => s.companionOpen);
  const setSidebarCollapsed = useAgentStore((s) => s.setSidebarCollapsed);
  const openCompanion = useAgentStore((s) => s.openCompanion);
  const closeCompanion = useAgentStore((s) => s.closeCompanion);
  const createSession = useAgentStore((s) => s.createSession);
  const setActiveNav = useAgentStore((s) => s.setActiveNav);

  // Sync light / dark theme class on <html>
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme]);

  React.useEffect(() => {
    const isDesk = isElectronDesktop();
    setDesktop(isDesk);
    if (!isDesk || !window.electronAPI) return;

    void window.electronAPI.windowIsMaximized().then(setMaximized);
    const unsubMax = window.electronAPI.onWindowMaximizeChange(setMaximized);
    const unsubNew = window.electronAPI.onNewChat(() => {
      createSession('新会话');
    });
    const unsubPerks = window.electronAPI.onOpenPerks(() => {
      setActiveNav('perks');
    });
    return () => {
      unsubMax();
      unsubNew();
      unsubPerks();
    };
  }, [createSession, setActiveNav]);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--shell)] text-[var(--fg)] flex flex-col transition-colors duration-200">
      {/* Slim Top Frameless Bar matching DeepSeek Harness / ChatGPT Work */}
      <div
        style={desktop ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties) : undefined}
        className="h-10 shrink-0 flex items-center justify-between px-3 select-none"
      >
        <div
          style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
          className="flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
            title={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          {sidebarCollapsed ? (
            <span className="ml-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--fg-muted)]">
              <HubLogo size={14} framed={false} />
              GoogleHub
            </span>
          ) : null}
        </div>

        <div
          style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
          className="flex items-center gap-0.5"
        >
          <button
            type="button"
            onClick={() =>
              companionOpen
                ? closeCompanion()
                : openCompanion('https://www.youtube.com', 'YouTube')
            }
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer',
              companionOpen
                ? 'bg-[var(--surface-active)] text-[var(--fg)]'
                : 'text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
            )}
            title={companionOpen ? '收起右侧官方伴随面板' : '打开右侧官方伴随面板'}
          >
            <PanelRight className="h-4 w-4" />
          </button>

          {desktop ? (
            <div className="ml-1.5 flex items-center">
              <button
                type="button"
                onClick={() => void window.electronAPI?.windowMinimize()}
                className="flex h-7 w-9 items-center justify-center rounded text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                aria-label="最小化"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void window.electronAPI?.windowToggleMaximize()}
                className="flex h-7 w-9 items-center justify-center rounded text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                aria-label={maximized ? '还原' : '最大化'}
              >
                {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => void window.electronAPI?.windowClose()}
                className="flex h-7 w-9 items-center justify-center rounded text-[var(--fg-muted)] hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                aria-label="关闭"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">{children}</div>
    </div>
  );
}
