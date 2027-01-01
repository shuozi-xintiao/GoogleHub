'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Play, Loader2, X, Terminal } from 'lucide-react';
import { toast } from 'sonner';
import { isElectronDesktop, runLocalCli } from '@/lib/desktop-bridge';
import { useAgentStore } from '@/store/use-agent-store';
import { SPRING_SMOOTH, SPRING_SNAPPY } from '@/lib/motion';
import { cn, copyToClipboard } from '@/lib/utils';

const RUNNABLE_LANGS = new Set(['bash', 'sh', 'shell', 'zsh', 'powershell', 'ps1', 'cmd']);

interface RunOutput {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
}

function CodeBlock({ className, children }: { className?: string; children?: React.ReactNode }) {
  const [copied, setCopied] = React.useState(false);
  const [sweepKey, setSweepKey] = React.useState(0);
  const [running, setRunning] = React.useState(false);
  const [output, setOutput] = React.useState<RunOutput | null>(null);
  const [desktop, setDesktop] = React.useState(false);

  const activeWorkspace = useAgentStore((s) => s.activeWorkspace);
  const codeText = String(children ?? '').replace(/\n$/, '');
  const match = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
  const lang = (match?.[1] ?? 'text').toLowerCase();
  const lineCount = codeText ? codeText.split(/\r?\n/).length : 0;
  const runnable = desktop && RUNNABLE_LANGS.has(lang);

  React.useEffect(() => {
    setDesktop(isElectronDesktop());
  }, []);

  const handleCopy = async () => {
    const ok = await copyToClipboard(codeText);
    if (ok) {
      setCopied(true);
      setSweepKey((k) => k + 1);
      toast.success('已复制代码');
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleRun = async () => {
    if (running || !codeText.trim()) return;
    setRunning(true);
    try {
      const res = await runLocalCli({ command: codeText, cwd: activeWorkspace || undefined });
      setOutput({
        ok: res.ok,
        stdout: res.stdout || '',
        stderr: res.stderr || res.error || '',
        exitCode: res.exitCode ?? null,
        durationMs: res.durationMs ?? 0,
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SMOOTH}
      className="my-3 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-muted)] shadow-sm"
    >
      {/* Monochrome Terminal Header with laser copy sweep */}
      <div
        className={cn(
          'relative overflow-hidden flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--shell)] px-3.5 py-2 text-[10.5px] text-[var(--fg-muted)]'
        )}
      >
        {sweepKey > 0 ? <span key={sweepKey} className="hub-code-sweep pointer-events-none absolute inset-0" /> : null}
        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-[var(--fg)]/18" />
            <span className="h-2 w-2 rounded-full bg-[var(--fg)]/18" />
            <span className="h-2 w-2 rounded-full bg-[var(--fg)]/18" />
          </span>
          <span className="font-mono uppercase tracking-wider text-[var(--fg-secondary)]">
            {lang}
          </span>
          <span className="text-[10px] text-[var(--fg-subtle)] tabular-nums">
            {lineCount} 行
          </span>
        </div>

        <div className="relative z-10 flex items-center gap-1.5 shrink-0">
          {runnable ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={running}
              onClick={() => void handleRun()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--fg)] hover:border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-60"
              title="在当前工作区执行此命令"
            >
              {running ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-2.5 w-2.5 fill-current" />
              )}
              <span>{running ? '运行中' : '运行'}</span>
            </motion.button>
          ) : null}

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-medium hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer"
          >
            <AnimatePresence mode="wait" initial={false}>
              {copied ? (
                <motion.span
                  key="copied"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                  className="inline-flex items-center gap-1 text-emerald-500"
                >
                  <Check className="h-3 w-3" />
                  已复制
                </motion.span>
              ) : (
                <motion.span
                  key="copy"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={SPRING_SNAPPY}
                  className="inline-flex items-center gap-1"
                >
                  <Copy className="h-3 w-3" />
                  复制
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>

      <pre className="overflow-x-auto p-3.5 font-mono text-[12px] leading-relaxed text-[var(--fg)]">
        <code className={className}>{codeText}</code>
      </pre>

      {/* Expandable Inline Execution Output Drawer */}
      <AnimatePresence initial={false}>
        {output ? (
          <motion.div
            key="cli-output"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_SMOOTH}
            className="overflow-hidden border-t border-[var(--border)] bg-[var(--canvas)]"
          >
            <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-[var(--border)] text-[10.5px]">
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Terminal className="h-3 w-3 text-[var(--fg-muted)]" />
                <span className={output.ok ? 'text-emerald-500' : 'text-rose-500'}>
                  {output.ok ? '完成' : '异常'} (exit {output.exitCode ?? '?'})
                </span>
                <span className="text-[var(--fg-subtle)] tabular-nums">· {output.durationMs}ms</span>
              </span>
              <button
                type="button"
                onClick={() => setOutput(null)}
                className="rounded p-0.5 text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
                aria-label="收起输出"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <pre className="max-h-52 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-[var(--fg-secondary)] whitespace-pre-wrap">
              {output.stdout || output.stderr || '(无输出)'}
            </pre>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

export function MarkdownView({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn('text-[14px] leading-relaxed text-[var(--fg)] space-y-2.5 break-words', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 text-lg font-semibold text-[var(--fg)] border-b border-[var(--border)] pb-1">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-3 mb-1.5 text-base font-semibold text-[var(--fg)]">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-2.5 mb-1 text-sm font-semibold text-[var(--fg)]">{children}</h3>
          ),
          p: ({ children }) => <p className="leading-7 text-[var(--fg)]">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 text-[var(--fg)]">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 text-[var(--fg)]">{children}</ol>,
          li: ({ children }) => <li className="leading-7">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-[var(--accent)] bg-[var(--accent-soft)] pl-3 py-1.5 my-2 text-[var(--fg-secondary)] rounded-r-md">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="w-full border-collapse text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-[var(--surface-muted)]">{children}</thead>,
          th: ({ children }) => (
            <th className="border-b border-[var(--border)] px-3 py-2 text-left font-medium text-[var(--fg)]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[var(--border)] px-3 py-2 text-[var(--fg-secondary)]">
              {children}
            </td>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-fg)] underline underline-offset-2 hover:opacity-80"
            >
              {children}
            </a>
          ),
          code: ({ className: codeClass, children }) => {
            const isBlock = Boolean(codeClass) || String(children ?? '').includes('\n');
            if (isBlock) return <CodeBlock className={codeClass}>{children}</CodeBlock>;
            return (
              <code className="rounded bg-[var(--surface-muted)] border border-[var(--border)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--fg)]">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <>{children}</>,
          hr: () => <hr className="my-3 border-[var(--border)]" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
