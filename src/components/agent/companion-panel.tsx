'use client';

import * as React from 'react';
import { X, ExternalLink, RotateCw, Globe } from 'lucide-react';
import { useAgentStore } from '@/store/use-agent-store';
import { isElectronDesktop, openExternalUrl } from '@/lib/desktop-bridge';
import { cn } from '@/lib/utils';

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

  React.useEffect(() => {
    setDesktop(isElectronDesktop());
  }, []);

  if (!companionOpen) return null;

  return (
    <aside className="w-[460px] xl:w-[520px] shrink-0 border-l border-[var(--border)] bg-[var(--canvas)] flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-2.5 py-2 bg-[var(--shell)]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {QUICK_TABS.map((t) => {
            const active = companionUrl.includes(new URL(t.url).hostname);
            return (
              <button
                key={t.label}
                type="button"
                onClick={() => openCompanion(t.url, t.label)}
                className={cn(
                  'rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--canvas)] text-[var(--fg)] shadow-sm'
                    : 'text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {desktop ? (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="rounded p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
              title="刷新"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void openExternalUrl(companionUrl)}
            className="rounded p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
            title="浏览器打开"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={closeCompanion}
            className="rounded p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
            title="收起面板"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 relative bg-[var(--canvas)]">
        {desktop ? (
          <webview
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
              桌面 EXE 版内置独立持久化登录会话，可直接在此使用 YouTube、NotebookLM、Flow 与 Colab。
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
    </aside>
  );
}
