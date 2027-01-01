'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ExternalLink, RotateCw, Globe } from 'lucide-react';
import { useAgentStore } from '@/store/use-agent-store';
import { isElectronDesktop, openExternalUrl } from '@/lib/desktop-bridge';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PulseProgress } from '@/components/ui/pulse';

const QUICK_TABS = [
  { label: 'YouTube', url: 'https://www.youtube.com' },
  { label: 'NotebookLM', url: 'https://notebooklm.google.com' },
  { label: 'Flow', url: 'https://labs.google/fx/tools/flow' },
  { label: 'Colab', url: 'https://colab.research.google.com' },
  { label: 'Drive', url: 'https://drive.google.com' },
  { label: 'AI Studio', url: 'https://aistudio.google.com' },
];

export function CompanionPanel() {
  const companionOpen = useAgentStore((s) => s.companionOpen);
  const companionUrl = useAgentStore((s) => s.companionUrl);
  const openCompanion = useAgentStore((s) => s.openCompanion);
  const closeCompanion = useAgentStore((s) => s.closeCompanion);
  const [desktop, setDesktop] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [webLoading, setWebLoading] = React.useState(false);
  const webviewCleanupRef = React.useRef<(() => void) | null>(null);

  const attachWebview = React.useCallback((el: HTMLElement | null) => {
    webviewCleanupRef.current?.();
    webviewCleanupRef.current = null;
    if (!el) return;
    const start = () => setWebLoading(true);
    const stop = () => setWebLoading(false);
    el.addEventListener('did-start-loading', start);
    el.addEventListener('did-stop-loading', stop);
    el.addEventListener('did-fail-load', stop);
    webviewCleanupRef.current = () => {
      el.removeEventListener('did-start-loading', start);
      el.removeEventListener('did-stop-loading', stop);
      el.removeEventListener('did-fail-load', stop);
    };
  }, []);

  React.useEffect(() => {
    setDesktop(isElectronDesktop());
  }, []);

  return (
    <AnimatePresence initial={false}>
      {companionOpen ? (
        <motion.aside
          key="companion-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 480, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={SPRING_SMOOTH}
          className="shrink-0 h-full overflow-hidden border-l border-[var(--border)] bg-[var(--canvas)]"
        >
          <div className="w-[480px] h-full flex flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-2.5 py-2 bg-[var(--shell)]">
              <div className="flex items-center gap-0.5 overflow-x-auto">
                {QUICK_TABS.map((t) => {
                  let active = false;
                  try {
                    active = companionUrl.includes(new URL(t.url).hostname);
                  } catch {
                    active = false;
                  }
                  return (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => openCompanion(t.url, t.label)}
                      className={cn(
                        'relative rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer',
                        active
                          ? 'text-[var(--fg)]'
                          : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="companion-tab-active"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg bg-[var(--canvas)] shadow-sm border border-[var(--border)]/70"
                        />
                      ) : null}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {desktop ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85, rotate: 90 }}
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="rounded-md p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
                    title="刷新"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </motion.button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void openExternalUrl(companionUrl)}
                  className="rounded-md p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
                  title="浏览器打开"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={closeCompanion}
                  className="rounded-md p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
                  title="收起面板"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 relative bg-[var(--canvas)]">
              <PulseProgress active={desktop && webLoading} />
              {desktop ? (
                <webview
                  ref={attachWebview}
                  key={`${companionUrl}-${reloadKey}`}
                  src={companionUrl}
                  partition="persist:google-hub"
                  allowpopups={true}
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <Globe className="h-8 w-8 text-[var(--fg-subtle)]" />
                  <div className="text-xs font-medium text-[var(--fg)]">网页模式不支持内嵌登录态</div>
                  <p className="text-[11px] text-[var(--fg-muted)] max-w-xs leading-relaxed">
                    桌面版内置独立持久化登录会话，可直接在此使用 YouTube、NotebookLM、Flow 与 Colab。
                  </p>
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(companionUrl)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--canvas)] cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    打开官方网页
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
