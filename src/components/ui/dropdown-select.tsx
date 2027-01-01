'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

export interface DropdownSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: DropdownOption<T>[];
  direction?: 'up' | 'down';
  align?: 'left' | 'right';
  triggerClassName?: string;
  menuClassName?: string;
  prefixIcon?: React.ReactNode;
  placeholder?: string;
  title?: string;
}

export function DropdownSelect<T extends string = string>({
  value,
  onChange,
  options,
  direction = 'down',
  align = 'left',
  triggerClassName,
  menuClassName,
  prefixIcon,
  placeholder = '请选择',
  title,
}: DropdownSelectProps<T>) {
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
    <div ref={rootRef} className="relative inline-flex">
      <motion.button
        type="button"
        title={title}
        whileTap={{ scale: 0.96 }}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)] transition-colors cursor-pointer select-none whitespace-nowrap',
          open && 'bg-[var(--surface-hover)] text-[var(--fg)]',
          triggerClassName
        )}
      >
        {prefixIcon ? <span className="inline-flex shrink-0">{prefixIcon}</span> : null}
        <span className="truncate max-w-[168px]">{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={cn(
            'h-3 w-3 shrink-0 text-[var(--fg-subtle)] transition-transform duration-200',
            open && 'rotate-180'
          )}
        />
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: direction === 'up' ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: direction === 'up' ? 4 : -4 }}
            transition={SPRING_SNAPPY}
            style={{
              boxShadow: 'var(--menu-shadow)',
              transformOrigin: `${direction === 'up' ? 'bottom' : 'top'} ${align === 'right' ? 'right' : 'left'}`,
            }}
            className={cn(
              'absolute z-50 min-w-[184px] max-w-[290px] max-h-64 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 backdrop-blur-xl',
              direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2',
              align === 'right' ? 'right-0' : 'left-0',
              menuClassName
            )}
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
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--fg)]'
                      : 'text-[var(--fg-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--fg)]'
                  )}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {opt.icon ? (
                      <span className="mt-0.5 shrink-0">{opt.icon}</span>
                    ) : null}
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium truncate">
                        {opt.label}
                      </div>
                      {opt.description ? (
                        <div className="text-[10.5px] text-[var(--fg-muted)] leading-snug mt-0.5">
                          {opt.description}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {active ? (
                    <motion.span
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING_SNAPPY}
                      className="shrink-0"
                    >
                      <Check className="h-3.5 w-3.5 text-[var(--fg)]" />
                    </motion.span>
                  ) : null}
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
