'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface TabOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

export interface TabsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: TabOption<T>[];
  className?: string;
}

export function Tabs<T extends string>({ value, onChange, options, className }: TabsProps<T>) {
  const pillId = React.useId();

  return (
    <div
      className={cn(
        'inline-flex items-center gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-0.5',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
              active ? 'text-[var(--fg)]' : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
            )}
          >
            {active ? (
              <motion.span
                layoutId={pillId}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-[10px] bg-[var(--canvas)] shadow-sm border border-[var(--border)]/60"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
