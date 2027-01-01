'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Sparkles,
  PlusCircle,
  FolderPlus,
  Settings,
  Sun,
  Moon,
  PanelRight,
  Clock,
  Users,
  Package,
  MessageSquare,
  CornerDownLeft,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { GOOGLE_PERKS, SLASH_INTENTS } from '@/data/google-perks';
import { useAgentStore } from '@/store/use-agent-store';
import { pickLocalFolder } from '@/lib/desktop-bridge';
import { resolveIcon } from '@/lib/icons';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PulseMark } from '@/components/ui/pulse';

interface PaletteItem {
  id: string;
  group: '快捷指令' | 'Google 权益直达' | '最近会话' | '系统与工作区';
  label: string;
  hint: string;
  icon: React.ReactNode;
  keywords?: string;
  action: () => void;
}

export function CommandPalette({
  onSelectPrompt,
}: {
  onSelectPrompt: (prompt: string) => void;
}) {
  const open = useAgentStore((s) => s.commandPaletteOpen);
  const setOpen = useAgentStore((s) => s.setCommandPaletteOpen);
  const theme = useAgentStore((s) => s.theme);
  const sessions = useAgentStore((s) => s.sessions);
  const companionOpen = useAgentStore((s) => s.companionOpen);

  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const toggleTheme = useAgentStore((s) => s.toggleTheme);
  const createSession = useAgentStore((s) => s.createSession);
  const selectSession = useAgentStore((s) => s.selectSession);
  const addWorkspace = useAgentStore((s) => s.addWorkspace);
  const openCompanion = useAgentStore((s) => s.openCompanion);
  const closeCompanion = useAgentStore((s) => s.closeCompanion);
  const openSettingsModal = useAgentStore((s) => s.openSettingsModal);
  const requestComposerFocus = useAgentStore((s) => s.requestComposerFocus);

  const [query, setQuery] = React.useState('');
  const [activeIdx, setActiveIdx] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Global keyboard shortcuts: Ctrl/Cmd+K (Command Palette) & Ctrl/Cmd+N (New Chat)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useAgentStore.getState().commandPaletteOpen);
      } else if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        createSession('新会话');
        requestComposerFocus();
      } else if (e.key === 'Escape' && useAgentStore.getState().commandPaletteOpen) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen, createSession, requestComposerFocus]);

  React.useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = React.useMemo<PaletteItem[]>(() => {
    const slashItems: PaletteItem[] = SLASH_INTENTS.map((item) => ({
      id: `slash-${item.cmd}`,
      group: '快捷指令',
      label: `${item.cmd}  ${item.label}`,
      hint: item.hint,
      icon: <Sparkles className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
      keywords: `${item.cmd} ${item.label} ${item.hint}`,
      action: () => onSelectPrompt(item.template),
    }));

    const perkItems: PaletteItem[] = GOOGLE_PERKS.map((perk) => {
      const Icon = resolveIcon(perk.icon);
      return {
        id: `perk-${perk.id}`,
        group: 'Google 权益直达',
        label: perk.name,
        hint: perk.shortLabel,
        icon: <Icon className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: `${perk.name} ${perk.shortLabel} ${perk.category} ${perk.description}`,
        action: () => openCompanion(perk.officialUrl, perk.shortLabel),
      };
    });

    const sessionItems: PaletteItem[] = sessions.slice(0, 12).map((s) => ({
      id: `session-${s.id}`,
      group: '最近会话',
      label: s.title,
      hint: '跳转会话',
      icon: <MessageSquare className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
      keywords: s.title,
      action: () => selectSession(s.id),
    }));

    const systemItems: PaletteItem[] = [
      {
        id: 'sys-new-chat',
        group: '系统与工作区',
        label: '新建会话',
        hint: 'Ctrl+N',
        icon: <PlusCircle className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'new chat 新建',
        action: () => {
          createSession('新会话');
          requestComposerFocus();
        },
      },
      {
        id: 'sys-add-workspace',
        group: '系统与工作区',
        label: '添加本地工作区目录',
        hint: '选择文件夹',
        icon: <FolderPlus className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'workspace folder 目录 工作区',
        action: () => {
          void pickLocalFolder().then((picked) => {
            if (picked.ok && picked.path) {
              addWorkspace(picked.path);
              toast.success('已添加工作区');
            }
          });
        },
      },
      {
        id: 'sys-theme',
        group: '系统与工作区',
        label: theme === 'dark' ? '切换至浅色极简主题' : '切换至黑曜石深色主题',
        hint: '外观',
        icon:
          theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
          ),
        keywords: 'theme dark light 主题 深色 浅色',
        action: () => toggleTheme(),
      },
      {
        id: 'sys-companion',
        group: '系统与工作区',
        label: companionOpen ? '收起右侧伴随面板' : '打开右侧伴随面板',
        hint: 'YouTube / NotebookLM',
        icon: <PanelRight className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'companion panel webview 伴随',
        action: () =>
          companionOpen ? closeCompanion() : openCompanion('https://www.youtube.com', 'YouTube'),
      },
      {
        id: 'sys-group',
        group: '系统与工作区',
        label: '进入 Agent 群聊（圆桌多角色协作）',
        hint: '4 人协作',
        icon: <Users className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'group chat 群聊 多agent 圆桌 讨论',
        action: () => setActiveNav('group'),
      },
      {
        id: 'sys-perks',
        group: '系统与工作区',
        label: '查看权益全景与实时配额',
        hint: '权益与插件',
        icon: <ExternalLink className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'perks quota 权益 配额',
        action: () => setActiveNav('perks'),
      },
      {
        id: 'sys-automations',
        group: '系统与工作区',
        label: '打开自动化任务',
        hint: '任务模板',
        icon: <Clock className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'automation task 自动化',
        action: () => setActiveNav('automations'),
      },
      {
        id: 'sys-artifacts',
        group: '系统与工作区',
        label: '打开产物库',
        hint: '图片 / Notebook',
        icon: <Package className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'artifacts images notebook 产物',
        action: () => setActiveNav('artifacts'),
      },
      {
        id: 'sys-settings',
        group: '系统与工作区',
        label: '打开设置（Gemini API / MCP / 桌面）',
        hint: '配置',
        icon: <Settings className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
        keywords: 'settings api mcp key 设置',
        action: () => openSettingsModal('gemini'),
      },
    ];

    return [...slashItems, ...systemItems, ...sessionItems, ...perkItems];
  }, [
    onSelectPrompt,
    openCompanion,
    sessions,
    selectSession,
    createSession,
    requestComposerFocus,
    addWorkspace,
    theme,
    toggleTheme,
    companionOpen,
    closeCompanion,
    setActiveNav,
    openSettingsModal,
  ]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    return allItems
      .filter((item) =>
        `${item.label} ${item.hint} ${item.group} ${item.keywords ?? ''}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 20);
  }, [allItems, query]);

  React.useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const executeItem = (item?: PaletteItem) => {
    if (!item) return;
    setOpen(false);
    item.action();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(filtered[activeIdx]);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="全局命令面板"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-[5px]"
            onClick={() => setOpen(false)}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={SPRING_SNAPPY}
            style={{ boxShadow: 'var(--menu-shadow)' }}
            className="relative z-10 w-full max-w-[580px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-2xl"
          >
            {/* Search Header */}
            <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--fg-muted)]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="搜索指令、Google 权益、历史会话或快捷操作…"
                className="flex-1 bg-transparent text-[14px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none"
              />
              <kbd className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-muted)]">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[380px] overflow-y-auto p-1.5 space-y-0.5">
              {filtered.length === 0 ? (
                <div className="py-10 flex flex-col items-center gap-3 text-center text-xs text-[var(--fg-subtle)]">
                  <PulseMark key={query} size={30} variant="draw" strokeWidth={9} className="text-[var(--fg-muted)]" />
                  没有匹配「{query}」的指令或会话
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const active = idx === activeIdx;
                  const showGroup = idx === 0 || filtered[idx - 1].group !== item.group;
                  return (
                    <React.Fragment key={item.id}>
                      {showGroup ? (
                        <div className="px-2.5 pt-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--fg-subtle)]">
                          {item.group}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => executeItem(item)}
                        className={cn(
                          'relative w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                          active ? 'text-[var(--fg)]' : 'text-[var(--fg-secondary)]'
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="cmdk-active"
                            transition={SPRING_SNAPPY}
                            className="absolute inset-0 rounded-xl bg-[var(--accent-soft)]"
                          />
                        ) : null}
                        <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                          {item.icon}
                          <span className="truncate text-[13px] font-medium">{item.label}</span>
                        </span>
                        <span className="relative z-10 flex items-center gap-1.5 shrink-0 text-[11px] text-[var(--fg-subtle)]">
                          <span>{item.hint}</span>
                          {active ? <CornerDownLeft className="h-3 w-3 text-[var(--fg-muted)]" /> : null}
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Footer Key Hints */}
            <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--shell)]/70 px-4 py-2 text-[10.5px] text-[var(--fg-subtle)]">
              <div className="flex items-center gap-3">
                <span>↑↓ 选择</span>
                <span>↵ 执行</span>
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <PulseMark size={12} variant="beat" strokeWidth={12} interval={2} className="text-[var(--accent)]" />
                GoogleHub Command
              </span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
