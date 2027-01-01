'use client';

import * as React from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  PanelLeft,
  PanelRight,
  Search,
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
  const engine = useAgentStore((s) => s.engine);
  const detectedEngines = useAgentStore((s) => s.detectedEngines);
  const agyUsage = useAgentStore((s) => s.agyUsage);
  const integrations = useAgentStore((s) => s.integrations);

  const setSidebarCollapsed = useAgentStore((s) => s.setSidebarCollapsed);
  const openCompanion = useAgentStore((s) => s.openCompanion);
  const closeCompanion = useAgentStore((s) => s.closeCompanion);
  const createSession = useAgentStore((s) => s.createSession);
  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const setCommandPaletteOpen = useAgentStore((s) => s.setCommandPaletteOpen);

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

  const apiReady = Boolean(integrations.gemini.enabled && integrations.gemini.apiKey.trim());
  const engineReady =
    engine === 'antigravity'
      ? Boolean(detectedEngines?.agy.installed)
      : engine === 'gemini-cli'
        ? true
        : apiReady;
  const primaryQuota = agyUsage[0]?.remainingPct;
  const telemetryLabel =
    engine === 'antigravity'
      ? detectedEngines?.agy.installed
        ? primaryQuota !== undefined
          ? `Antigravity · ${primaryQuota}%`
          : 'Antigravity 就绪'
        : 'Antigravity 未检测'
      : engine === 'gemini-cli'
        ? 'Gemini CLI'
        : apiReady
          ? 'Gemini API'
          : '未配 API';

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen overflow-hidden bg-[var(--shell)] text-[var(--fg)] flex flex-col transition-colors duration-250">
        {/* Top Frameless Bar — zero duplicate actions */}
        <div
          style={desktop ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties) : undefined}
          className={cn(
            'h-10 shrink-0 flex items-center justify-between pr-3 select-none gap-3',
            isMac ? 'pl-[76px]' : 'pl-3'
          )}
        >
          {/* Left: Sidebar toggle + collapsed home link */}
          <div
            style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
            className="flex items-center gap-1.5 min-w-0"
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
                <motion.button
                  key="collapsed-brand"
                  type="button"
                  onClick={() => setActiveNav('chat')}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={SPRING_SNAPPY}
                  className="ml-0.5 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[12px] font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                  title="返回对话首页"
                >
                  <HubLogo size={14} framed={false} />
                  GoogleHub
                </motion.button>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Center: Global Command Palette Trigger (Ctrl+K) */}
          <div
            style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
            className="hidden sm:flex items-center justify-center flex-1 max-w-[340px]"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => setCommandPaletteOpen(true)}
              className="w-full flex items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--canvas)]/70 hover:bg-[var(--canvas)] hover:border-[var(--border-strong)] px-3 py-1 text-[11.5px] text-[var(--fg-subtle)] hover:text-[var(--fg-secondary)] transition-colors cursor-pointer"
              title="打开全局命令面板（搜索指令、权益、会话、操作）"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Search className="h-3 w-3 shrink-0" />
                <span className="truncate">搜索指令、权益、会话…</span>
              </span>
              <kbd className="shrink-0 rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.2 font-mono text-[9.5px] text-[var(--fg-muted)]">
                {isMac ? '⌘K' : 'Ctrl K'}
              </kbd>
            </motion.button>
          </div>

          {/* Right: Live Telemetry Pill (opens Perks/Quota) + Companion toggle + Window controls */}
          <div
            style={desktop ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined}
            className="flex items-center gap-1"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setActiveNav('perks')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--canvas)]/70 hover:bg-[var(--canvas)] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-secondary)] hover:text-[var(--fg)] transition-colors cursor-pointer tabular-nums"
              title="查看本机引擎状态与实时账户配额"
            >
              <span className="relative inline-flex h-1.5 w-1.5">
                {engineReady ? (
                  <span className="hub-dot-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
                ) : null}
                <span
                  className={cn(
                    'relative inline-flex h-1.5 w-1.5 rounded-full',
                    engineReady ? 'bg-emerald-500' : 'bg-zinc-400'
                  )}
                />
              </span>
              <span>{telemetryLabel}</span>
            </motion.button>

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
              <div className="ml-1 flex items-center">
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
