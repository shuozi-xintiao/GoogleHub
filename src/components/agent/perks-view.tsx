'use client';

import * as React from 'react';
import { ArrowLeft, PanelRightOpen, Sparkles, Plug, RefreshCw, Download, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { GOOGLE_PERKS } from '@/data/google-perks';
import { useAgentStore } from '@/store/use-agent-store';
import { detectLocalEngines, fetchAgyUsage, installGeminiCli } from '@/lib/desktop-bridge';
import { ACCENT_STYLES, resolveIcon } from '@/lib/icons';
import { cn, formatRelativeTime } from '@/lib/utils';
import { useNow } from '@/lib/use-now';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { SpotlightCard } from '@/components/ui/spotlight-card';
import { PulseLine } from '@/components/ui/pulse';

export function PerksView({ onTryPrompt }: { onTryPrompt: (prompt: string) => void }) {
  const perkUsage = useAgentStore((s) => s.perkUsage);
  const mcpServers = useAgentStore((s) => s.integrations.mcpServers);
  const detectedEngines = useAgentStore((s) => s.detectedEngines);
  const agyUsage = useAgentStore((s) => s.agyUsage);
  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const setDetectedEngines = useAgentStore((s) => s.setDetectedEngines);
  const setAgyUsage = useAgentStore((s) => s.setAgyUsage);
  const openCompanion = useAgentStore((s) => s.openCompanion);
  const openSettingsModal = useAgentStore((s) => s.openSettingsModal);
  const nowMs = useNow(60_000);

  const [refreshing, setRefreshing] = React.useState(false);
  const [installingCli, setInstallingCli] = React.useState(false);

  const usedPerks = GOOGLE_PERKS.filter((p) => (perkUsage[p.id]?.count ?? 0) > 0);
  const totalValue = GOOGLE_PERKS.reduce((sum, p) => sum + p.monthlyValueUsd, 0);
  const unlockedValue = usedPerks.reduce((sum, p) => sum + p.monthlyValueUsd, 0);
  const enabledMcp = mcpServers.filter((s) => s.enabled).length;

  const handleRefreshLive = async () => {
    setRefreshing(true);
    try {
      const [det, usage] = await Promise.all([detectLocalEngines(), fetchAgyUsage()]);
      if (det) setDetectedEngines(det);
      if (usage.length) setAgyUsage(usage);
      toast.success('已刷新本机引擎与账号配额');
    } finally {
      setRefreshing(false);
    }
  };

  const handleInstallGeminiCli = async () => {
    setInstallingCli(true);
    try {
      const res = await installGeminiCli();
      if (res.ok) {
        toast.success('Gemini CLI 安装成功');
        const det = await detectLocalEngines();
        if (det) setDetectedEngines(det);
      } else {
        toast.error(res.error || '安装失败');
      }
    } finally {
      setInstallingCli(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 sm:px-10 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
              <h1 className="font-serif text-[26px] font-normal tracking-tight text-[var(--fg)]">权益与插件</h1>
              <PulseLine className="w-28 h-5" />
            </div>
            <p className="text-xs text-[var(--fg-muted)]">
              直连本机 Antigravity / Gemini CLI / GitHub CLI，实时读取真实账号配额。
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshLive()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              刷新配额
            </button>
            <button
              type="button"
              onClick={() => openSettingsModal('mcp')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <Plug className="h-3.5 w-3.5 text-cyan-500" />
              MCP ({enabledMcp})
            </button>
          </div>
        </div>

        {/* Real Local Engines & Live agy usage */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--fg)]">本机引擎直连状态</span>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <Badge variant={detectedEngines?.agy.installed ? 'emerald' : 'muted'}>
                <CheckCircle2 className="h-3 w-3" />
                Antigravity {detectedEngines?.agy.version || (detectedEngines?.agy.installed ? '已安装' : '未检测')}
              </Badge>
              <Badge variant={detectedEngines?.gh.installed ? 'emerald' : 'muted'}>
                GitHub CLI {detectedEngines?.gh.installed ? '就绪' : '未装'}
              </Badge>
              <Badge variant={detectedEngines?.git.installed ? 'emerald' : 'muted'}>
                Git {detectedEngines?.git.installed ? '就绪' : '未装'}
              </Badge>
              {detectedEngines?.geminiCli.installed ? (
                <Badge variant="emerald">Gemini CLI 就绪</Badge>
              ) : (
                <button
                  type="button"
                  disabled={installingCli}
                  onClick={() => void handleInstallGeminiCli()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-50"
                >
                  {installingCli ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                  安装 Gemini CLI
                </button>
              )}
            </div>
          </div>

          {agyUsage.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)]">
              {agyUsage.map((item) => (
                <div key={`${item.group}-${item.metric}`} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--fg-secondary)] font-medium truncate">
                      {item.group} · {item.metric === 'Weekly Limit Remaining' ? '周剩余' : item.metric === 'Five Hour Limit Remaining' ? '5小时剩余' : item.metric}
                    </span>
                    <span className="font-semibold text-[var(--fg)] tabular-nums">
                      {item.remainingPct}%
                    </span>
                  </div>
                  <Progress value={item.remainingPct} max={100} />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2 pt-2 border-t border-[var(--border)]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--fg-secondary)]">
                  已激活 <strong className="text-[var(--fg)]">{usedPerks.length}</strong> / {GOOGLE_PERKS.length} 项 Google 权益
                </span>
                <span className="text-[var(--fg-muted)] tabular-nums">
                  等效价值约 <strong className="text-emerald-600 dark:text-emerald-400">${unlockedValue}</strong> / ${totalValue}
                </span>
              </div>
              <Progress value={usedPerks.length} max={GOOGLE_PERKS.length} />
            </div>
          )}
        </div>

        {/* Perks Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {GOOGLE_PERKS.map((perk, idx) => {
            const Icon = resolveIcon(perk.icon);
            const accent = ACCENT_STYLES[perk.accentColor];
            const usage = perkUsage[perk.id];
            const active = (usage?.count ?? 0) > 0;
            return (
              <SpotlightCard
                key={perk.id}
                index={idx}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                          accent.iconBg,
                          accent.iconText
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[var(--fg)]">{perk.name}</div>
                        <div className="text-[11px] text-[var(--fg-muted)]">
                          {perk.category} ·{' '}
                          {active && nowMs !== null
                            ? `已调用 ${usage.count} 次（${formatRelativeTime(usage.lastUsedAt, nowMs)}）`
                            : '暂未激活'}
                        </div>
                      </div>
                    </div>
                    <Badge variant={active ? 'emerald' : 'muted'}>{active ? '已用' : '闲置'}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--fg-muted)]">{perk.idleMicroTip}</p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onTryPrompt(perk.suggestedPrompt)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-active)] transition-colors cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                    立即调用
                  </button>
                  <button
                    type="button"
                    onClick={() => openCompanion(perk.officialUrl, perk.shortLabel)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <PanelRightOpen className="h-3.5 w-3.5" />
                    侧栏
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
