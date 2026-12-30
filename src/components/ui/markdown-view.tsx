'use client';

import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { cn, copyToClipboard } from '@/lib/utils';

function CodeBlock({ className, children }: { className?: string; children?: React.ReactNode }) {
  const [copied, setCopied] = React.useState(false);
  const codeText = String(children ?? '').replace(/\n$/, '');
  const match = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
  const lang = match?.[1] ?? 'text';

  const handleCopy = async () => {
    const ok = await copyToClipboard(codeText);
    if (ok) {
      setCopied(true);
      toast.success('已复制代码');
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5 text-[10px] text-[var(--fg-muted)]">
        <span className="font-mono uppercase tracking-wider">{lang}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 hover:text-[var(--fg)] transition-colors cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-[var(--fg)]">
        <code className={className}>{codeText}</code>
      </pre>
    </div>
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
