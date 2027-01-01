'use client';

import * as React from 'react';
import { ArrowLeft, Download, FileCode2, PlaySquare, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import type { AgentArtifact } from '@/types';
import { useAgentStore } from '@/store/use-agent-store';
import { downloadTextFile } from '@/lib/storage-io';
import { SpotlightCard } from '@/components/ui/spotlight-card';
import { PulseLine, PulseMark } from '@/components/ui/pulse';

interface IndexedArtifact {
  sessionId: string;
  sessionTitle: string;
  artifact: AgentArtifact;
}

export function ArtifactsView() {
  const sessions = useAgentStore((s) => s.sessions);
  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const selectSession = useAgentStore((s) => s.selectSession);
  const openCompanion = useAgentStore((s) => s.openCompanion);

  const items = React.useMemo<IndexedArtifact[]>(() => {
    const out: IndexedArtifact[] = [];
    for (const s of sessions) {
      for (const m of s.messages) {
        if (!m.artifacts) continue;
        for (const a of m.artifacts) {
          out.push({ sessionId: s.id, sessionTitle: s.title, artifact: a });
        }
      }
    }
    return out;
  }, [sessions]);

  return (
    <div className="h-full overflow-y-auto px-6 sm:px-10 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setActiveNav('chat')}
            className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回对话
          </button>
          <div className="flex items-center gap-3">
            <h1 className="font-serif text-[26px] font-normal tracking-tight text-[var(--fg)]">产物库</h1>
            <PulseLine className="w-28 h-5" />
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            自动汇总对话中由 Agent 生成的全部 Nano Banana 图片、Colab 笔记本与影音学习卡片。
          </p>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] py-20 flex flex-col items-center justify-center gap-2 text-center">
            <PulseMark size={40} variant="draw" strokeWidth={8} className="text-[var(--fg-subtle)]" />
            <div className="text-sm font-medium text-[var(--fg-secondary)]">暂无生成产物</div>
            <p className="text-xs text-[var(--fg-muted)]">
              在对话中使用 /生图、/Colab 或粘贴 YouTube 链接后，产物会自动归档到这里。
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map(({ sessionId, sessionTitle, artifact }, idx) => {
              if (artifact.type === 'image') {
                return (
                  <SpotlightCard
                    key={artifact.id}
                    index={idx}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--border-strong)] transition-colors"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={artifact.dataUrl} alt={artifact.prompt} className="w-full h-48 object-cover bg-black" />
                    <div className="p-3 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => selectSession(sessionId)}
                        className="truncate text-[var(--fg-muted)] hover:text-[var(--fg)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="h-3 w-3 shrink-0" />
                        {sessionTitle}
                      </button>
                      <a
                        href={artifact.dataUrl}
                        download={`nano-banana-${artifact.id}.png`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-[var(--fg)] font-medium hover:bg-[var(--surface-active)] shrink-0"
                      >
                        <Download className="h-3 w-3" />
                        下载
                      </a>
                    </div>
                  </SpotlightCard>
                );
              }

              if (artifact.type === 'notebook') {
                return (
                  <SpotlightCard
                    key={artifact.id}
                    index={idx}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
                  >
                    <div className="flex items-start gap-2.5">
                      <FileCode2 className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--fg)] truncate">{artifact.title}</div>
                        <div className="text-[11px] text-[var(--fg-muted)] font-mono">
                          {artifact.filename} · {artifact.cellCount} 单元格
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border)]">
                      <button
                        type="button"
                        onClick={() => selectSession(sessionId)}
                        className="truncate text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                      >
                        来自：{sessionTitle}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadTextFile(artifact.filename, artifact.ipynbJson, 'application/x-ipynb+json');
                          toast.success(`已下载 ${artifact.filename}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--fg)] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        下载
                      </button>
                    </div>
                  </SpotlightCard>
                );
              }

              return (
                <SpotlightCard
                  key={artifact.id}
                  index={idx}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="flex items-start gap-2.5">
                    <PlaySquare className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--fg)] truncate">{artifact.title}</div>
                      <div className="text-[11px] text-[var(--fg-muted)] truncate">{artifact.url}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border)]">
                    <button
                      type="button"
                      onClick={() => selectSession(sessionId)}
                      className="truncate text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer"
                    >
                      来自：{sessionTitle}
                    </button>
                    <button
                      type="button"
                      onClick={() => openCompanion(artifact.url, artifact.title)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 font-medium text-[var(--fg)] cursor-pointer"
                    >
                      侧栏打开
                    </button>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
