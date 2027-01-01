'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUp,
  Square,
  Plus,
  Folder,
  FolderPlus,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Shield,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  type AgentEngine,
  type AgentFocusMode,
  type PermissionMode,
  type ThinkingLevel,
} from '@/types';
import { GOOGLE_PERKS, SLASH_INTENTS } from '@/data/google-perks';
import { useAgentStore } from '@/store/use-agent-store';
import { pickLocalFolder } from '@/lib/desktop-bridge';
import {
  findActiveGroupAndLevel,
  groupAgyModels,
  pickModelForGroupAndTier,
} from '@/lib/model-groups';
import { resolveIcon } from '@/lib/icons';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { DropdownSelect, type DropdownOption } from '@/components/ui/dropdown-select';
import { ThinkingSlider } from '@/components/ui/thinking-slider';
import { PulseMark } from '@/components/ui/pulse';

interface AgentComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSend: (text?: string) => void;
  onStop?: () => void;
  onTypingPulse?: () => void;
  loading: boolean;
  apiModel: string;
  onApiModelChange: (model: string) => void;
  centered?: boolean;
}

function folderLabel(dirPath: string): string {
  if (!dirPath) return '无工作区';
  const parts = dirPath.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || dirPath;
}

const FALLBACK_AGY_MODELS = [
  { id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' },
  { id: 'gemini-4-neon-medium', label: 'Gemini Neon (Medium)' },
  { id: 'gemini-4-neon-high', label: 'Gemini Neon (High)' },
  { id: 'gemini-4-neon-xhigh', label: 'Gemini Neon (XHigh)' },
  { id: 'gemini-4-carbon-low', label: 'Gemini Carbon (Low)' },
  { id: 'gemini-4-carbon-medium', label: 'Gemini Carbon (Medium)' },
  { id: 'gemini-4-carbon-high', label: 'Gemini Carbon (High)' },
  { id: 'gemini-4-hydrogen-low', label: 'Gemini Hydrogen (Low)' },
  { id: 'gemini-4-hydrogen-medium', label: 'Gemini Hydrogen (Medium)' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini Hydrogen (High)' },
  { id: 'gemini-pro-orchestrator-neon', label: 'Orchestrator (Neon)' },
  { id: 'claude-sonnet-5-5-low', label: 'Claude Sonnet 5.5 (Low)' },
  { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)' },
  { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)' },
];

export function AgentComposer({
  value,
  onChange,
  onSend,
  onStop,
  onTypingPulse,
  loading,
  apiModel,
  onApiModelChange,
  centered,
}: AgentComposerProps) {
  const engine = useAgentStore((s) => s.engine);
  const setEngine = useAgentStore((s) => s.setEngine);
  const agyModel = useAgentStore((s) => s.agyModel);
  const setAgyModel = useAgentStore((s) => s.setAgyModel);
  const agyModels = useAgentStore((s) => s.agyModels);
  const apiThinkingLevel = useAgentStore((s) => s.apiThinkingLevel);
  const setApiThinkingLevel = useAgentStore((s) => s.setApiThinkingLevel);
  const workspaces = useAgentStore((s) => s.workspaces);
  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const addWorkspace = useAgentStore((s) => s.addWorkspace);
  const setActiveWorkspace = useAgentStore((s) => s.setActiveWorkspace);
  const permissionMode = useAgentStore((s) => s.permissionMode);
  const setPermissionMode = useAgentStore((s) => s.setPermissionMode);
  const agentMode = useAgentStore((s) => s.agentMode);
  const setAgentMode = useAgentStore((s) => s.setAgentMode);
  const autoSelectPerks = useAgentStore((s) => s.autoSelectPerks);
  const setAutoSelectPerks = useAgentStore((s) => s.setAutoSelectPerks);
  const composerFocusNonce = useAgentStore((s) => s.composerFocusNonce);

  const [popover, setPopover] = React.useState<'none' | 'slash' | 'perk'>('none');
  const [focused, setFocused] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const lastPulseRef = React.useRef(0);

  const modelChoices = agyModels.length > 0 ? agyModels : FALLBACK_AGY_MODELS;
  const agyGroups = React.useMemo(() => groupAgyModels(modelChoices), [modelChoices]);
  const activeAgy = React.useMemo(
    () => findActiveGroupAndLevel(agyGroups, agyModel),
    [agyGroups, agyModel]
  );

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(180, Math.max(centered ? 64 : 44, el.scrollHeight))}px`;
  }, [value, centered]);

  React.useEffect(() => {
    if (composerFocusNonce > 0) {
      window.setTimeout(() => textareaRef.current?.focus(), 40);
    }
  }, [composerFocusNonce]);

  const emitTypingPulse = () => {
    if (!onTypingPulse) return;
    const now = Date.now();
    if (now - lastPulseRef.current > 120) {
      lastPulseRef.current = now;
      onTypingPulse();
    }
  };

  const handlePickWorkspace = async () => {
    const picked = await pickLocalFolder();
    if (picked.ok && picked.path) {
      addWorkspace(picked.path);
      toast.success(`已切换工作区：${folderLabel(picked.path)}`);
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      setPopover('none');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!loading && value.trim()) {
        setPopover('none');
        onSend();
      }
    }
  };

  const PermIcon =
    permissionMode === 'full'
      ? ShieldAlert
      : permissionMode === 'readonly'
        ? Shield
        : ShieldCheck;

  const permOptions: DropdownOption<PermissionMode>[] = [
    {
      value: 'full',
      label: '完全权限',
      description: '自动执行命令与文件修改',
      icon: <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />,
    },
    {
      value: 'standard',
      label: '标准模式',
      description: '允许编辑，谨慎执行高危命令',
      icon: <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />,
    },
    {
      value: 'readonly',
      label: '仅只读',
      description: '仅分析规划，不改动本机文件',
      icon: <Shield className="h-3.5 w-3.5 text-zinc-400" />,
    },
  ];

  const engineOptions: DropdownOption<AgentEngine>[] = [
    {
      value: 'antigravity',
      label: 'Antigravity',
      description: '直连本机 agy · 免 API Key',
    },
    {
      value: 'gemini-api',
      label: 'Gemini API',
      description: '官方 AI Studio · 含生图/视频',
    },
    {
      value: 'gemini-cli',
      label: 'Gemini CLI',
      description: '本地命令行 Agent',
    },
  ];

  const focusOptions: DropdownOption<AgentFocusMode>[] = [
    { value: 'all', label: '全部权益', description: '自由组合开发与创作工具' },
    { value: 'dev', label: '开发模式', description: '侧重代码、CLI 与 Colab GPU' },
    { value: 'creator', label: '创作模式', description: '侧重生图、视频与播客脚本' },
  ];

  const workspaceOptions: DropdownOption<string>[] = [
    ...workspaces.map((w) => ({
      value: w,
      label: folderLabel(w),
      description: w,
      icon: <Folder className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
    })),
    {
      value: '__ADD_NEW__',
      label: '添加新工作区目录…',
      icon: <FolderPlus className="h-3.5 w-3.5 text-[var(--fg-muted)]" />,
    },
  ];

  const agyBaseOptions: DropdownOption<string>[] = agyGroups.map((g) => ({
    value: g.baseId,
    label: g.baseLabel,
    description:
      g.levels.length > 1
        ? `支持 ${g.levels.map((l) => l.labelZh).join(' / ')} 思考等级`
        : '自动推理',
  }));

  const apiModelOptions: DropdownOption<string>[] = [
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', description: '深度推理与复杂调度' },
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', description: '低延迟高速响应' },
  ];

  const apiThinkingStops = [
    { value: 'low', label: '低' },
    { value: 'medium', label: '中' },
    { value: 'high', label: '高' },
  ];

  const menuDirection = centered ? 'down' : 'up';

  return (
    <div className={cn('relative w-full', centered ? 'max-w-[740px] mx-auto' : 'max-w-[760px] mx-auto')}>
      {/* Above-composer Context Controls */}
      {centered ? (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5 px-1">
          {workspaces.length === 0 ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => void handlePickWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title="直接选择本地项目目录"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[var(--fg-muted)]" />
              <span>绑定工作区</span>
            </motion.button>
          ) : (
            <DropdownSelect
              value={activeWorkspace}
              onChange={(v) => {
                if (v === '__ADD_NEW__') void handlePickWorkspace();
                else setActiveWorkspace(v);
              }}
              options={workspaceOptions}
              placeholder="选择工作区"
              direction="down"
              prefixIcon={<Folder className="h-3.5 w-3.5 text-[var(--fg-muted)]" />}
              menuClassName="min-w-[240px]"
            />
          )}

          <DropdownSelect
            value={agentMode}
            onChange={setAgentMode}
            options={focusOptions}
            direction="down"
            prefixIcon={<Sparkles className="h-3.5 w-3.5 text-[var(--fg-muted)]" />}
            menuClassName="min-w-[210px]"
          />

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => setAutoSelectPerks(!autoSelectPerks)}
            className={cn(
              'ml-0.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer',
              autoSelectPerks
                ? 'border-[var(--border-strong)] bg-[var(--accent-soft)] text-[var(--fg)]'
                : 'border-[var(--border)] bg-transparent text-[var(--fg-subtle)] hover:text-[var(--fg)]'
            )}
            title="开启后，AI 会根据你的需求自主选择并调用 Nano Banana、YouTube、Colab、NotebookLM、Flow 与本地工具"
          >
            <span className="relative inline-flex h-1.5 w-1.5">
              {autoSelectPerks ? (
                <span className="hub-dot-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
              ) : null}
              <span
                className={cn(
                  'relative inline-flex h-1.5 w-1.5 rounded-full',
                  autoSelectPerks ? 'bg-emerald-500' : 'bg-zinc-400'
                )}
              />
            </span>
            自动选权益
          </motion.button>
        </div>
      ) : null}

      {/* Animated Popovers */}
      <AnimatePresence>
        {popover === 'slash' ? (
          <motion.div
            key="popover-slash"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={SPRING_SNAPPY}
            style={{ boxShadow: 'var(--menu-shadow)', transformOrigin: 'bottom left' }}
            className="absolute bottom-full left-0 mb-2 w-80 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 z-30"
          >
            <div className="px-2.5 py-1 text-[10px] font-medium text-[var(--fg-subtle)]">
              快捷调度指令
            </div>
            {SLASH_INTENTS.map((item) => (
              <button
                key={item.cmd}
                type="button"
                onClick={() => {
                  onChange(item.template);
                  setPopover('none');
                  window.setTimeout(() => textareaRef.current?.focus(), 10);
                }}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--fg)]">
                    <span className="font-mono">{item.cmd}</span>
                    <span>{item.label}</span>
                  </div>
                  <p className="text-[11px] text-[var(--fg-muted)] truncate">{item.hint}</p>
                </div>
              </button>
            ))}
          </motion.div>
        ) : popover === 'perk' ? (
          <motion.div
            key="popover-perk"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={SPRING_SNAPPY}
            style={{ boxShadow: 'var(--menu-shadow)', transformOrigin: 'bottom left' }}
            className="absolute bottom-full left-0 mb-2 w-80 max-h-72 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 z-30"
          >
            <div className="px-2.5 py-1 text-[10px] font-medium text-[var(--fg-subtle)]">
              提及 Google 权益工具
            </div>
            {GOOGLE_PERKS.map((perk) => {
              const Icon = resolveIcon(perk.icon);
              return (
                <button
                  key={perk.id}
                  type="button"
                  onClick={() => {
                    const snippet = `请使用 ${perk.shortLabel}：`;
                    onChange(value ? `${value.trimEnd()} ${snippet}` : snippet);
                    setPopover('none');
                    window.setTimeout(() => textareaRef.current?.focus(), 10);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <Icon className="h-3.5 w-3.5 text-[var(--fg-muted)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--fg)] truncate">{perk.name}</div>
                    <div className="text-[10px] text-[var(--fg-muted)] truncate">{perk.description}</div>
                  </div>
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Floating Elevated Composer Card with Monochrome Conic Border Beam */}
      <div
        className={cn(
          'hub-composer-beam',
          (focused || loading) && 'is-active',
          loading && 'is-loading'
        )}
        style={{ boxShadow: 'var(--composer-shadow)' }}
      >
        <div className="relative rounded-[26px] bg-[var(--surface)]">
          <textarea
            ref={textareaRef}
            value={value}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v);
              emitTypingPulse();
              if (v === '/') setPopover('slash');
              else if (v.endsWith('@')) setPopover('perk');
              else if (popover !== 'none' && !v.includes('/') && !v.includes('@')) setPopover('none');
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              autoSelectPerks
                ? '直接说出你的目标，AI 会按需自动调度 Google 权益与本机工具…'
                : engine === 'antigravity'
                  ? '直接交给本机 Antigravity (agy) 执行任务，/ 调用指令，@ 提及权益'
                  : engine === 'gemini-cli'
                    ? '直接交给本机 Gemini CLI 执行任务…'
                    : '描述你想要构建或完成的内容，/ 调用指令，@ 提及权益'
            }
            className="w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[15px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none leading-relaxed"
            rows={centered ? 2 : 1}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            {/* Left Toolbar: + and rounded Permission dropdown */}
            <div className="flex items-center gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => setPopover(popover === 'slash' ? 'none' : popover === 'perk' ? 'slash' : 'perk')}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="插入 / 指令或 @ 权益"
              >
                <Plus
                  className={cn(
                    'h-3.5 w-3.5 transition-transform duration-200',
                    popover !== 'none' && 'rotate-45'
                  )}
                />
              </motion.button>

              <DropdownSelect
                value={permissionMode}
                onChange={setPermissionMode}
                options={permOptions}
                direction={menuDirection}
                align="left"
                prefixIcon={
                  <PermIcon
                    className={cn(
                      'h-3.5 w-3.5',
                      permissionMode === 'full'
                        ? 'text-amber-500'
                        : permissionMode === 'readonly'
                          ? 'text-zinc-400'
                          : 'text-emerald-500'
                    )}
                  />
                }
                menuClassName="min-w-[216px]"
                title="控制 Agent / Antigravity 是否允许执行命令与修改文件"
              />
            </div>

            {/* Right Toolbar: rounded Engine + Model dropdowns + morphing Send/Stop */}
            <div className="flex items-center gap-1.5">
              <DropdownSelect
                value={engine}
                onChange={setEngine}
                options={engineOptions}
                direction={menuDirection}
                align="right"
                triggerClassName="border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg)] hover:border-[var(--border-strong)]"
                menuClassName="min-w-[224px]"
                title="切换执行引擎"
              />

              {engine === 'antigravity' && activeAgy ? (
                <>
                  <DropdownSelect
                    value={activeAgy.group.baseId}
                    onChange={(nextBaseId) => {
                      const nextGroup = agyGroups.find((g) => g.baseId === nextBaseId);
                      if (!nextGroup) return;
                      const currentTier = activeAgy.group.levels[activeAgy.levelIndex]?.tier ?? 'high';
                      setAgyModel(pickModelForGroupAndTier(nextGroup, currentTier));
                    }}
                    options={agyBaseOptions}
                    direction={menuDirection}
                    align="right"
                    triggerClassName="text-[var(--fg-secondary)]"
                    menuClassName="min-w-[216px]"
                    title="选择基础模型（右侧滑条调节思考等级）"
                  />
                  {activeAgy.group.levels.length > 1 ? (
                    <ThinkingSlider
                      stops={activeAgy.group.levels.map((l) => ({
                        value: l.modelId,
                        label: l.labelZh,
                      }))}
                      value={activeAgy.group.levels[activeAgy.levelIndex]?.modelId ?? agyModel}
                      onChange={setAgyModel}
                    />
                  ) : null}
                </>
              ) : engine === 'gemini-api' ? (
                <>
                  <DropdownSelect
                    value={apiModel}
                    onChange={onApiModelChange}
                    options={apiModelOptions}
                    direction={menuDirection}
                    align="right"
                    triggerClassName="text-[var(--fg-secondary)]"
                    menuClassName="min-w-[216px]"
                  />
                  <ThinkingSlider
                    stops={apiThinkingStops}
                    value={apiThinkingLevel}
                    onChange={(v) => setApiThinkingLevel(v as ThinkingLevel)}
                  />
                </>
              ) : null}

              <AnimatePresence mode="popLayout" initial={false}>
                {loading ? (
                  <motion.button
                    key="btn-stop"
                    type="button"
                    initial={{ scale: 0.72, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.72, opacity: 0 }}
                    whileTap={{ scale: 0.88 }}
                    transition={SPRING_SNAPPY}
                    onClick={onStop}
                    className="group/stop flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-on)] hover:opacity-90 transition-opacity cursor-pointer"
                    aria-label="停止"
                    title="执行中（点击停止）"
                  >
                    <span className="group-hover/stop:hidden">
                      <PulseMark size={18} variant="loading" strokeWidth={12} />
                    </span>
                    <Square className="hidden group-hover/stop:block h-3 w-3 fill-current" />
                  </motion.button>
                ) : (
                  <motion.button
                    key="btn-send"
                    type="button"
                    initial={{ scale: 0.72, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.72, opacity: 0 }}
                    whileTap={value.trim() ? { scale: 0.88 } : undefined}
                    transition={SPRING_SNAPPY}
                    disabled={!value.trim()}
                    onClick={() => {
                      setPopover('none');
                      onSend();
                    }}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed',
                      value.trim()
                        ? 'bg-[var(--accent)] text-[var(--accent-on)] hover:opacity-90'
                        : 'bg-[var(--surface-active)] text-[var(--fg-subtle)]'
                    )}
                    aria-label="发送"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
