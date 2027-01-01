'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Download,
  ExternalLink,
  Copy,
  Check,
  PlaySquare,
  FileCode2,
  PanelRightOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AgentArtifact, AgentToolStep, ChatMessage } from '@/types';
import { PERK_MAP } from '@/data/google-perks';
import { resolveIcon } from '@/lib/icons';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
import { cn, copyToClipboard } from '@/lib/utils';
import { downloadTextFile } from '@/lib/storage-io';
import { openExternalUrl } from '@/lib/desktop-bridge';
import { MarkdownView } from '@/components/ui/markdown-view';
import { PulseLoader } from '@/components/ui/hub-logo';
import { PulseMark } from '@/components/ui/pulse';

interface AgentMessageProps {
  message: ChatMessage;
  onOpenCompanion: (url: string, title?: string) => void;
}

function StepsTrace({ steps }: { steps: AgentToolStep[] }) {
  const [expanded, setExpanded] = React.useState(false);
  if (!steps.length) return null;

  const running = steps.some((s) => s.status === 'running');
  const hasError = steps.some((s) => s.status === 'error');

  return (
    <div className="mb-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] overflow-hidden">
      {running ? <div className="hub-shimmer-bar" /> : null}

      {/* Header Toggle */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-[12px] text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          {running ? (
            <PulseLoader size={15} />
          ) : hasError ? (
            <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          )}
          <span className="truncate font-medium">
            {running
              ? `正在协同调度 ${steps[steps.length - 1].title}…`
              : `已协同调度 ${steps.length} 项 Google / MCP 能力`}
          </span>
        </span>
        <ChevronRight
          className={cn(
            'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
            expanded && 'rotate-90'
          )}
        />
      </button>

      {/* Kinetic Horizontal Multi-Perk Pipeline Track */}
      <div className="px-3.5 pb-2.5 pt-0.5 overflow-x-auto">
        <div className="inline-flex items-center gap-0 min-w-max">
          {steps.map((s, idx) => {
            const perk = PERK_MAP.get(s.perkId);
            const Icon = resolveIcon(perk?.icon ?? 'Sparkles');
            const isRun = s.status === 'running';
            const isDone = s.status === 'done';
            return (
              <React.Fragment key={s.id}>
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={SPRING_SNAPPY}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors',
                    isRun
                      ? 'border-[var(--border-strong)] bg-[var(--canvas)] text-[var(--fg)] shadow-sm'
                      : isDone
                        ? 'border-[var(--border)] bg-[var(--canvas)]/70 text-[var(--fg-secondary)]'
                        : 'border-rose-500/35 bg-rose-500/10 text-rose-500'
                  )}
                >
                  {isRun ? (
                    <PulseMark size={12} variant="loading" strokeWidth={13} className="text-[var(--accent)]" />
                  ) : isDone ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                  )}
                  <Icon className="h-3 w-3 shrink-0 opacity-80" />
                  <span className="max-w-[120px] truncate">{s.title}</span>
                </motion.div>

                {idx < steps.length - 1 ? (
                  <svg className="w-6 h-3 text-[var(--fg-subtle)] shrink-0" viewBox="0 0 24 12" fill="none">
                    <line
                      x1="1"
                      y1="6"
                      x2="21"
                      y2="6"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      className={isRun || steps[idx + 1]?.status === 'running' ? 'hub-pipeline-dash' : undefined}
                      strokeDasharray={isDone ? undefined : '3 3'}
                    />
                    <path d="M18 3L22 6L18 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Expandable Detail Logs */}
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            key="steps-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_SMOOTH}
            className="overflow-hidden"
          >
            <div className="border-t border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
              {steps.map((s) => {
                const perk = PERK_MAP.get(s.perkId);
                const Icon = resolveIcon(perk?.icon ?? 'Sparkles');
                return (
                  <div key={s.id} className="px-3.5 py-2.5 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0 text-[var(--fg)] font-medium">
                        <Icon className="h-3.5 w-3.5 text-[var(--fg-muted)] shrink-0" />
                        <span className="truncate">{s.title}</span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 tabular-nums',
                          s.status === 'done'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : s.status === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-[var(--accent-fg)]'
                        )}
                      >
                        {s.status === 'running' ? '运行中' : s.durationMs ? `${s.durationMs}ms` : s.status === 'done' ? '完成' : '异常'}
                      </span>
                    </div>
                    <p className="text-[var(--fg-muted)] pl-5">{s.summary}</p>
                    {s.detail ? (
                      <pre className="ml-5 mt-1 max-h-28 overflow-auto rounded-lg bg-[var(--surface-muted)] p-2 font-mono text-[10.5px] text-[var(--fg-secondary)] whitespace-pre-wrap">
                        {s.detail}
                      </pre>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ArtifactCard({
  artifact,
  onOpenCompanion,
}: {
  artifact: AgentArtifact;
  onOpenCompanion: (url: string, title?: string) => void;
}) {
  const [copied, setCopied] = React.useState(false);

  if (artifact.type === 'image') {
    const ext = artifact.mimeType?.includes('jpeg') ? 'jpg' : 'png';
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.975, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SMOOTH}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden max-w-lg shadow-sm hover:border-[var(--border-strong)] transition-colors"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={artifact.dataUrl} alt={artifact.prompt} className="w-full h-auto object-contain bg-black" />
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-t border-[var(--border)] text-[11px]">
          <span className="truncate text-[var(--fg-muted)]">Nano Banana · {artifact.model ?? '官方生图'}</span>
          <a
            href={artifact.dataUrl}
            download={`nano-banana-${artifact.id}.${ext}`}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-[var(--fg)] hover:bg-[var(--surface-active)] transition-colors shrink-0 font-medium"
          >
            <Download className="h-3 w-3" />
            保存图片
          </a>
        </div>
      </motion.div>
    );
  }

  if (artifact.type === 'notebook') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SMOOTH}
        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 hover:border-[var(--border-strong)] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <FileCode2 className="h-4 w-4 text-amber-500 shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-[var(--fg)]">{artifact.title}</div>
            <div className="text-[11px] text-[var(--fg-muted)] font-mono">
              {artifact.filename} · {artifact.cellCount} 个单元格
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              downloadTextFile(artifact.filename, artifact.ipynbJson, 'application/x-ipynb+json');
              toast.success(`已下载 ${artifact.filename}`);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-[11px] text-[var(--fg)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Download className="h-3 w-3" />
            下载
          </button>
          <button
            type="button"
            onClick={() => onOpenCompanion('https://colab.research.google.com', 'Colab')}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] text-[var(--accent-on)] hover:opacity-90 cursor-pointer"
          >
            <PanelRightOpen className="h-3 w-3" />
            打开 Colab
          </button>
        </div>
      </motion.div>
    );
  }

  if (artifact.type === 'youtube-card') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SMOOTH}
        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 hover:border-[var(--border-strong)] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <PlaySquare className="h-4 w-4 text-rose-500 shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-[var(--fg)]">{artifact.title}</div>
            <div className="truncate text-[11px] text-[var(--fg-muted)]">{artifact.url}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenCompanion(artifact.url, 'YouTube')}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-[11px] text-[var(--fg)] hover:bg-[var(--surface-hover)] shrink-0 cursor-pointer"
        >
          <PanelRightOpen className="h-3 w-3" />
          侧栏观看
        </button>
      </motion.div>
    );
  }

  const perk = PERK_MAP.get(artifact.perkId);
  const Icon = resolveIcon(perk?.icon ?? 'Sparkles');

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={SPRING_SMOOTH}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-3 space-y-2 hover:border-[var(--border-strong)] transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <span className="truncate text-xs font-medium text-[var(--fg)]">{artifact.title}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {artifact.prompt ? (
            <button
              type="button"
              onClick={() => {
                void copyToClipboard(artifact.prompt!).then((ok) => {
                  if (ok) {
                    setCopied(true);
                    toast.success('已复制配套 Prompt');
                    window.setTimeout(() => setCopied(false), 1600);
                  }
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              复制 Prompt
            </button>
          ) : null}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={() => onOpenCompanion(artifact.url, perk?.shortLabel ?? artifact.title)}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-on)] hover:opacity-90 cursor-pointer"
          >
            <PanelRightOpen className="h-3 w-3" />
            {artifact.actionLabel}
          </motion.button>
          <button
            type="button"
            onClick={() => void openExternalUrl(artifact.url)}
            className="rounded-lg p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] cursor-pointer"
            title="系统浏览器打开"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {artifact.prompt ? <p className="text-[11px] text-[var(--fg-muted)] line-clamp-2">{artifact.prompt}</p> : null}
    </motion.div>
  );
}

export function AgentMessage({ message, onOpenCompanion }: AgentMessageProps) {
  if (message.role === 'user') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_SMOOTH}
        className="flex justify-end"
      >
        <div className="max-w-[78%] rounded-[20px] bg-[var(--surface-active)] px-4 py-2.5 text-[15px] text-[var(--fg)] whitespace-pre-wrap leading-relaxed">
          {message.content}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SMOOTH}
      className="group w-full space-y-2.5"
    >
      {message.steps && message.steps.length > 0 ? <StepsTrace steps={message.steps} /> : null}
      {message.artifacts && message.artifacts.length > 0 ? (
        <div className="space-y-2.5">
          {message.artifacts.map((art) => (
            <ArtifactCard key={art.id} artifact={art} onOpenCompanion={onOpenCompanion} />
          ))}
        </div>
      ) : null}
      {message.content ? (
        <MarkdownView content={message.content} />
      ) : message.steps?.some((s) => s.status === 'running') ? null : (
        <div className="inline-flex items-center gap-2 text-xs text-[var(--fg-muted)] py-1">
          <PulseLoader size={18} />
          思考与调度中…
        </div>
      )}
      {message.content ? <MessageActions content={message.content} model={message.model} /> : null}
    </motion.div>
  );
}

function MessageActions({ content, model }: { content: string; model?: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="flex items-center gap-2 pt-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
      <button
        type="button"
        onClick={() => {
          void copyToClipboard(content).then((ok) => {
            if (!ok) return;
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="group/copy inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
        title="复制回复"
      >
        {copied ? (
          <PulseMark size={13} variant="draw" strokeWidth={13} className="text-emerald-500" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        <span>{copied ? '已复制' : '复制'}</span>
      </button>
      {model ? (
        <span className="font-mono text-[10px] text-[var(--fg-subtle)] truncate">{model}</span>
      ) : null}
    </div>
  );
}
