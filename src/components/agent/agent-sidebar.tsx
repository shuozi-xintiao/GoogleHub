'use client';

import * as React from 'react';
import {
  PlusCircle,
  Sparkles,
  Clock,
  FolderOpen,
  FolderPlus,
  Package,
  Search,
  Pin,
  Trash2,
  Settings,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { GOOGLE_PERKS } from '@/data/google-perks';
import { useAgentStore } from '@/store/use-agent-store';
import { pickLocalFolder } from '@/lib/desktop-bridge';
import { useNow } from '@/lib/use-now';
import { HubLogo } from '@/components/ui/hub-logo';
import { cn } from '@/lib/utils';

function formatShortTime(iso: string, nowMs: number): string {
  const diff = nowMs - new Date(iso).getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}分`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3600_000)}时`;
  const days = Math.floor(diff / 86_400_000);
  if (days < 30) return `${days}天`;
  return `${Math.floor(days / 30)}月`;
}

function getFolderName(dirPath: string): string {
  const trimmed = dirPath.replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || dirPath;
}

export function AgentSidebar() {
  const theme = useAgentStore((s) => s.theme);
  const activeNav = useAgentStore((s) => s.activeNav);
  const sidebarCollapsed = useAgentStore((s) => s.sidebarCollapsed);
  const workspaces = useAgentStore((s) => s.workspaces);
  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const sessions = useAgentStore((s) => s.sessions);
  const activeSessionId = useAgentStore((s) => s.activeSessionId);
  const perkUsage = useAgentStore((s) => s.perkUsage);
  const integrations = useAgentStore((s) => s.integrations);
  const engine = useAgentStore((s) => s.engine);
  const detectedEngines = useAgentStore((s) => s.detectedEngines);

  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const toggleTheme = useAgentStore((s) => s.toggleTheme);
  const addWorkspace = useAgentStore((s) => s.addWorkspace);
  const removeWorkspace = useAgentStore((s) => s.setActiveWorkspace);
  const deleteWorkspaceItem = useAgentStore((s) => s.removeWorkspace);
  const setActiveWorkspace = useAgentStore((s) => s.setActiveWorkspace);
  const createSession = useAgentStore((s) => s.createSession);
  const selectSession = useAgentStore((s) => s.selectSession);
  const togglePinSession = useAgentStore((s) => s.togglePinSession);
  const deleteSession = useAgentStore((s) => s.deleteSession);
  const openSettingsModal = useAgentStore((s) => s.openSettingsModal);

  const nowMs = useNow(60_000);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');

  if (sidebarCollapsed) return null;

  const apiReady = Boolean(integrations.gemini.enabled && integrations.gemini.apiKey.trim());
  const engineReady =
    engine === 'antigravity'
      ? Boolean(detectedEngines?.agy.installed)
      : engine === 'gemini-cli'
        ? true
        : apiReady;
  const engineStatusLabel =
    engine === 'antigravity'
      ? detectedEngines?.agy.installed
        ? 'Antigravity 就绪'
        : 'Antigravity 未检测'
      : engine === 'gemini-cli'
        ? 'Gemini CLI 就绪'
        : apiReady
          ? 'API 就绪'
          : '配置 API';
  const activatedCount = GOOGLE_PERKS.filter((p) => (perkUsage[p.id]?.count ?? 0) > 0).length;

  const filteredSessions = [...sessions]
    .filter((s) => (!query.trim() ? true : s.title.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const handleAddWorkspace = async () => {
    const picked = await pickLocalFolder();
    if (picked.ok && picked.path) {
      addWorkspace(picked.path);
      toast.success(`已添加工作区：${getFolderName(picked.path)}`);
      return;
    }
    const manual = window.prompt('请输入本地工作区目录路径（如 D:\\projects\\my-app）：', activeWorkspace || 'D:\\');
    if (manual?.trim()) {
      addWorkspace(manual.trim());
      toast.success('已添加工作区');
    }
  };

  const navItems = [
    {
      id: 'perks' as const,
      label: '权益与插件',
      icon: Sparkles,
      meta: `${activatedCount}/${GOOGLE_PERKS.length}`,
    },
    { id: 'automations' as const, label: '自动化任务', icon: Clock },
    { id: 'artifacts' as const, label: '产物库', icon: Package },
  ];

  // suppress unused ref lint if any
  void removeWorkspace;

  return (
    <aside className="w-[248px] shrink-0 flex flex-col h-full px-3 pt-1 pb-2.5 select-none">
      {/* Brand Row */}
      <div className="flex items-center gap-2.5 px-2 pb-3">
        <HubLogo size={28} framed />
        <span className="truncate text-[14px] font-semibold tracking-tight text-[var(--fg)]">
          GoogleHub
        </span>
      </div>

      {/* Prominent New Chat Button (DeepSeek Harness style) */}
      <button
        type="button"
        onClick={() => createSession('新会话')}
        className="mb-3 w-full flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-[13px] font-medium text-[var(--fg)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)] transition-all cursor-pointer"
      >
        <PlusCircle className="h-4 w-4 text-[var(--fg-muted)]" />
        新会话
      </button>

      {/* Primary Navigation */}
      <nav className="space-y-0.5 mb-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(active ? 'chat' : item.id)}
              className={cn(
                'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-colors cursor-pointer',
                active
                  ? 'bg-[var(--surface-active)] text-[var(--fg)] font-medium'
                  : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 text-[var(--fg-muted)]" />
                {item.label}
              </span>
              {item.meta ? (
                <span className="text-[11px] text-[var(--fg-subtle)] tabular-nums">
                  {item.meta}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Middle: Workspaces + Recent Sessions */}
      <div className="flex-1 overflow-y-auto pr-0.5 space-y-5">
        {/* Workspaces */}
        <section className="space-y-1">
          <div className="flex items-center justify-between px-2.5 pb-0.5">
            <span className="text-[11px] font-medium text-[var(--fg-subtle)]">工作区</span>
            <button
              type="button"
              onClick={() => void handleAddWorkspace()}
              className="rounded p-1 text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title="添加本地工作区目录"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>
          {workspaces.map((dir) => {
            const active = dir === activeWorkspace;
            return (
              <div
                key={dir}
                onClick={() => setActiveWorkspace(dir)}
                className={cn(
                  'group flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--surface-hover)] text-[var(--fg)] font-medium'
                    : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)]'
                )}
                title={dir}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FolderOpen
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      active ? 'text-[var(--accent)]' : 'text-[var(--fg-subtle)]'
                    )}
                  />
                  <span className="truncate">{getFolderName(dir)}</span>
                </span>
                {workspaces.length > 1 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteWorkspaceItem(dir);
                    }}
                    className="rounded p-0.5 text-[var(--fg-subtle)] opacity-0 group-hover:opacity-100 hover:text-rose-500 transition-all cursor-pointer"
                    title="移除目录"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </section>

        {/* Recent Sessions */}
        <section className="space-y-1">
          <div className="flex items-center justify-between px-2.5 pb-0.5">
            <span className="text-[11px] font-medium text-[var(--fg-subtle)]">最近会话</span>
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setQuery('');
              }}
              className="rounded p-1 text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title="搜索会话"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </div>

          {searchOpen ? (
            <div className="px-1.5 pb-1">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选历史会话…"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--border-strong)]"
                autoFocus
              />
            </div>
          ) : null}

          {filteredSessions.length === 0 ? (
            <div className="px-2.5 py-3 text-[11px] text-[var(--fg-subtle)]">
              {query ? '无匹配会话' : '暂无历史会话'}
            </div>
          ) : (
            filteredSessions.map((s) => {
              const active = activeNav === 'chat' && s.id === activeSessionId;
              return (
                <div
                  key={s.id}
                  onClick={() => selectSession(s.id)}
                  className={cn(
                    'group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--surface-active)] text-[var(--fg)] font-medium'
                      : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {s.pinned ? (
                      <Pin className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                    ) : null}
                    <span className="truncate">{s.title}</span>
                  </span>

                  <span className="flex items-center gap-1 shrink-0">
                    <span className="text-[10.5px] text-[var(--fg-subtle)] tabular-nums group-hover:hidden">
                      {nowMs !== null ? formatShortTime(s.updatedAt, nowMs) : ''}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePinSession(s.id);
                      }}
                      className="hidden group-hover:inline-flex rounded p-0.5 text-[var(--fg-subtle)] hover:text-[var(--accent)] cursor-pointer"
                      title={s.pinned ? '取消置顶' : '置顶'}
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSession(s.id);
                      }}
                      className="hidden group-hover:inline-flex rounded p-0.5 text-[var(--fg-subtle)] hover:text-rose-500 cursor-pointer"
                      title="删除"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                </div>
              );
            })
          )}
        </section>
      </div>

      {/* Bottom Footer matching reference apps */}
      <div className="pt-2.5 mt-2 border-t border-[var(--border)] flex items-center justify-between gap-1 px-1">
        <button
          type="button"
          onClick={() => openSettingsModal('gemini')}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
          <span>设置</span>
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              engineReady ? 'bg-emerald-500' : 'bg-zinc-400'
            )}
            title={engineStatusLabel}
          />
        </button>
        <span className="truncate text-[10.5px] text-[var(--fg-subtle)]">{engineStatusLabel}</span>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
          title={theme === 'light' ? '切换到深色黑曜石模式' : '切换到浅色极简模式'}
        >
          {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>
      </div>
    </aside>
  );
}
