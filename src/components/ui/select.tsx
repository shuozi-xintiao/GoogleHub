'use client';

import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps {
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  options?: SelectOption[];
  className?: string;
  disabled?: boolean;
}

/** 全面替代原生直角 <select> 的圆角悬浮下拉组件 */
export function Select({
  className,
  options = [],
  value = '',
  onChange,
  disabled,
}: SelectProps) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3 text-sm text-[var(--fg)] transition-all hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/10 dark:focus-visible:ring-white/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          open && 'border-[var(--border-strong)]',
          className
        )}
      >
        <span className="truncate">{selected?.label ?? value ?? '请选择'}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[var(--fg-subtle)] transition-transform duration-150',
            open && 'rotate-180'
          )}
        />
      </button>

      {open ? (
        <div
          style={{ boxShadow: 'var(--menu-shadow)' }}
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5"
          role="listbox"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange?.({ target: { value: opt.value } });
                  setOpen(false);
                }}
                className={cn(
                  'w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--fg)] font-medium'
                    : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                )}
              >
                <span className="truncate">{opt.label}</span>
                {active ? <Check className="h-3.5 w-3.5 shrink-0 text-[var(--fg)]" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
