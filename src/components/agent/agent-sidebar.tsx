'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Sparkles,
  Clock,
  Users,
  FolderOpen,
  FolderPlus,
  Package,
  Pin,
  Trash2,
  Settings,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ConversationSession } from '@/types';
import { GOOGLE_PERKS } from '@/data/google-perks';
import { useAgentStore } from '@/store/use-agent-store';
import { pickLocalFolder } from '@/lib/desktop-bridge';
import { useNow } from '@/lib/use-now';
import { HubLogo } from '@/components/ui/hub-logo';
import { PulseMark } from '@/components/ui/pulse';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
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

interface SessionGroup {
  label: string;
  items: ConversationSession[];
}

/** ChatGPT 式会话分组：置顶 / 今天 / 最近 7 天 / 更早 */
function groupSessions(sessions: ConversationSession[], nowMs: number | null): SessionGroup[] {
  const sorted = [...sessions].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  const pinned = sorted.filter((s) => s.pinned);
  const rest = sorted.filter((s) => !s.pinned);

  if (nowMs === null) {
    return [
      { label: '置顶', items: pinned },
      { label: '最近', items: rest },
    ].filter((g) => g.items.length > 0);
  }

  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const weekMs = todayMs - 6 * 86_400_000;

  const today: ConversationSession[] = [];
  const week: ConversationSession[] = [];
  const earlier: ConversationSession[] = [];
  for (const s of rest) {
    const t = new Date(s.updatedAt).getTime();
    if (t >= todayMs) today.push(s);
    else if (t >= weekMs) week.push(s);
    else earlier.push(s);
  }

  return [
    { label: '置顶', items: pinned },
    { label: '今天', items: today },
    { label: '最近 7 天', items: week },
    { label: '更早', items: earlier },
  ].filter((g) => g.items.length > 0);
}

export function AgentSidebar() {
  const theme = useAgentStore((s) => s.theme);
  const activeNav = useAgentStore((s) => s.activeNav);
  const sidebarCollapsed = useAgentStore((s) => s.sidebarCollapsed);
  const workspaces = useAgentStore((s) => s.workspaces);
  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const sessions = useAgentStore((s) => s.sessions);
  const activeSessionId = useAgentStore((s) => s.activeSessionId);
  const groupActiveAgents = useAgentStore((s) => s.groupActiveAgents);
  const perkUsage = useAgentStore((s) => s.perkUsage);

  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const toggleTheme = useAgentStore((s) => s.toggleTheme);
  const addWorkspace = useAgentStore((s) => s.addWorkspace);
  const deleteWorkspaceItem = useAgentStore((s) => s.removeWorkspace);
  const setActiveWorkspace = useAgentStore((s) => s.setActiveWorkspace);
  const createSession = useAgentStore((s) => s.createSession);
  const selectSession = useAgentStore((s) => s.selectSession);
  const togglePinSession = useAgentStore((s) => s.togglePinSession);
  const deleteSession = useAgentStore((s) => s.deleteSession);
  const openSettingsModal = useAgentStore((s) => s.openSettingsModal);
  const requestComposerFocus = useAgentStore((s) => s.requestComposerFocus);

  const nowMs = useNow(60_000);
  const activatedCount = GOOGLE_PERKS.filter((p) => (perkUsage[p.id]?.count ?? 0) > 0).length;
  const sessionGroups = React.useMemo(() => groupSessions(sessions, nowMs), [sessions, nowMs]);

  const handleAddWorkspace = async () => {
    const picked = await pickLocalFolder();
    if (picked.ok && picked.path) {
      addWorkspace(picked.path);
      toast.success(`已添加工作区：${getFolderName(picked.path)}`);
      return;
    }
    const manual = window.prompt(
      '请输入本地工作区目录路径（如 ~/projects/my-app 或 D:\\projects\\my-app）：',
      activeWorkspace || ''
    );
    if (manual?.trim()) {
      addWorkspace(manual.trim());
      toast.success('已添加工作区');
    }
  };

  const navItems = [
    { id: 'group' as const, label: 'Agent 群聊', icon: Users, meta: `${groupActiveAgents.length}人` },
    {
      id: 'perks' as const,
      label: '权益与插件',
      icon: Sparkles,
      meta: `${activatedCount}/${GOOGLE_PERKS.length}`,
    },
    { id: 'automations' as const, label: '自动化任务', icon: Clock },
    { id: 'artifacts' as const, label: '产物库', icon: Package },
  ];

  return (
    <AnimatePresence initial={false}>
      {!sidebarCollapsed ? (
        <motion.aside
          key="sidebar"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 260, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={SPRING_SMOOTH}
          className="shrink-0 h-full overflow-hidden select-none"
        >
          <div className="w-[260px] h-full flex flex-col px-3 pt-1 pb-2.5">
            {/* Brand: 图标每隔几秒自动跳一次心跳，悬停时重描 */}
            <button
              type="button"
              onClick={() => setActiveNav('chat')}
              className="flex items-center gap-2.5 px-2 pb-3 text-left cursor-pointer group"
              title="返回对话首页"
            >
              <HubLogo size={28} framed animated />
              <span className="truncate font-serif text-[17px] tracking-tight text-[var(--fg)] group-hover:opacity-80 transition-opacity">
                GoogleHub
              </span>
            </button>

            {/* Claude 暖橙圆标 × ChatGPT 扁平新会话行 */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                createSession('新会话');
                requestComposerFocus();
              }}
              className="group mb-3 w-full flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-on)] shadow-sm transition-transform duration-200 group-hover:scale-110 group-hover:rotate-90">
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                新会话
              </span>
              <kbd className="font-mono text-[9.5px] text-[var(--fg-subtle)] opacity-0 group-hover:opacity-100 transition-opacity">
                Ctrl N
              </kbd>
            </motion.button>

            {/* 主导航：选中项图标变为正在画出的品牌脉搏 */}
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
                      'relative w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[13px] transition-colors cursor-pointer',
                      active
                        ? 'text-[var(--fg)] font-medium'
                        : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="sidebar-nav-active"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-xl bg-[var(--surface-active)]"
                      />
                    ) : null}
                    <span className="relative z-10 flex items-center gap-2.5">
                      <span className="flex h-4 w-4 items-center justify-center">
                        {active ? (
                          <PulseMark size={17} variant="draw" strokeWidth={12} className="text-[var(--accent)]" />
                        ) : (
                          <Icon className="h-4 w-4 text-[var(--fg-muted)]" />
                        )}
                      </span>
                      {item.label}
                    </span>
                    {item.meta ? (
                      <span className="relative z-10 text-[11px] text-[var(--fg-subtle)] tabular-nums">
                        {item.meta}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Scrollable Middle */}
            <div className="flex-1 overflow-y-auto pr-0.5 space-y-5">
              {/* Workspaces */}
              <section className="space-y-1">
                <div className="flex items-center justify-between px-2.5 pb-0.5">
                  <span className="text-[11px] font-medium text-[var(--fg-subtle)]">工作区</span>
                  {workspaces.length > 0 ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.88 }}
                      onClick={() => void handleAddWorkspace()}
                      className="rounded-md p-1 text-[var(--fg-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
                      title="添加本地工作区目录"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </motion.button>
                  ) : null}
                </div>
                {workspaces.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleAddWorkspace()}
                    className="w-full flex items-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-2.5 py-2 text-left text-[11.5px] text-[var(--fg-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--fg-secondary)] transition-colors cursor-pointer"
                  >
                    <FolderPlus className="h-3.5 w-3.5 shrink-0" />
                    添加本地工作区
                  </button>
                ) : (
                  workspaces.map((dir) => {
                    const active = dir === activeWorkspace;
                    return (
                      <div
                        key={dir}
                        onClick={() => setActiveWorkspace(dir)}
                        className={cn(
                          'group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer',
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
                      </div>
                    );
                  })
                )}
              </section>

              {/* Recent Sessions grouped by date (search unified in Ctrl+K) */}
              {sessionGroups.length === 0 ? (
                <section className="space-y-1">
                  <div className="px-2.5 pb-0.5">
                    <span className="text-[11px] font-medium text-[var(--fg-subtle)]">最近会话</span>
                  </div>
                  <div className="flex items-center gap-2 px-2.5 py-2 text-[11px] text-[var(--fg-subtle)]">
                    <PulseMark size={14} variant="static" strokeWidth={11} className="opacity-60" />
                    暂无历史会话
                  </div>
                </section>
              ) : (
                sessionGroups.map((group) => (
                  <section key={group.label} className="space-y-0.5">
                    <div className="px-2.5 pb-1">
                      <span className="text-[11px] font-medium text-[var(--fg-subtle)]">{group.label}</span>
                    </div>
                    {group.items.map((s) => {
                      const active = activeNav === 'chat' && s.id === activeSessionId;
                      return (
                        <div
                          key={s.id}
                          onClick={() => selectSession(s.id)}
                          className={cn(
                            'relative group flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer',
                            active
                              ? 'text-[var(--fg)] font-medium'
                              : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                          )}
                        >
                          {active ? (
                            <motion.span
                              layoutId="sidebar-session-active"
                              transition={SPRING_SNAPPY}
                              className="absolute inset-0 rounded-xl bg-[var(--surface-active)]"
                            />
                          ) : null}
                          <span className="relative z-10 flex items-center gap-1.5 min-w-0">
                            {active ? (
                              <PulseMark
                                key={`active-${s.id}`}
                                size={13}
                                variant="draw"
                                strokeWidth={13}
                                className="text-[var(--accent)]"
                              />
                            ) : s.pinned ? (
                              <Pin className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                            ) : null}
                            <span className="truncate">{s.title}</span>
                          </span>

                          <span className="relative z-10 flex items-center gap-1 shrink-0">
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
                    })}
                  </section>
                ))
              )}
            </div>

            {/* Footer: Settings + Theme */}
            <div className="pt-2.5 mt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => openSettingsModal('gemini')}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
                <span>设置</span>
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer overflow-hidden"
                title={theme === 'light' ? '切换到深色模式' : '切换到浅色模式'}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {theme === 'light' ? (
                    <motion.span
                      key="moon"
                      initial={{ rotate: -60, scale: 0.6, opacity: 0 }}
                      animate={{ rotate: 0, scale: 1, opacity: 1 }}
                      exit={{ rotate: 60, scale: 0.6, opacity: 0 }}
                      transition={SPRING_SNAPPY}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Moon className="h-3.5 w-3.5" />
                      <span>深色</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="sun"
                      initial={{ rotate: 60, scale: 0.6, opacity: 0 }}
                      animate={{ rotate: 0, scale: 1, opacity: 1 }}
                      exit={{ rotate: -60, scale: 0.6, opacity: 0 }}
                      transition={SPRING_SNAPPY}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Sun className="h-3.5 w-3.5" />
                      <span>浅色</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
