'use client';

import * as React from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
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
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [desktop, setDesktop] = React.useState(false);
  const [isMac, setIsMac] = React.useState(false);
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
    setIsMac(isDesk && window.electronAPI?.platform === 'darwin');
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
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen overflow-hidden bg-[var(--shell)] text-[var(--fg)] flex flex-col transition-colors duration-250">
        {/* Slim Top Frameless Bar */}
        <div
          style={desktop ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties) : undefined}
          className={cn(
            'h-10 shrink-0 flex items-center justify-between pr-3 select-none',
            isMac ? 'pl-[76px]' : 'pl-3'
          )}
        >
          <div
            style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
            className="flex items-center gap-1.5"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}
            >
              <PanelLeft className="h-4 w-4" />
            </motion.button>
            <AnimatePresence initial={false}>
              {sidebarCollapsed ? (
                <motion.span
                  key="collapsed-brand"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={SPRING_SNAPPY}
                  className="ml-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--fg-muted)]"
                >
                  <HubLogo size={14} framed={false} />
                  GoogleHub
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>

          <div
            style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
            className="flex items-center gap-0.5"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() =>
                companionOpen
                  ? closeCompanion()
                  : openCompanion('https://www.youtube.com', 'YouTube')
              }
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer',
                companionOpen
                  ? 'bg-[var(--surface-active)] text-[var(--fg)]'
                  : 'text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
              )}
              title={companionOpen ? '收起右侧官方伴随面板' : '打开右侧官方伴随面板'}
            >
              <PanelRight className="h-4 w-4" />
            </motion.button>

            {desktop && !isMac ? (
              <div className="ml-1.5 flex items-center">
                <button
                  type="button"
                  onClick={() => void window.electronAPI?.windowMinimize()}
                  className="flex h-7 w-9 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                  aria-label="最小化"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void window.electronAPI?.windowToggleMaximize()}
                  className="flex h-7 w-9 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                  aria-label={maximized ? '还原' : '最大化'}
                >
                  {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => void window.electronAPI?.windowClose()}
                  className="flex h-7 w-9 items-center justify-center rounded-md text-[var(--fg-muted)] hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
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
    </MotionConfig>
  );
}
