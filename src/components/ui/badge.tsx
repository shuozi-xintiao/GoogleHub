import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-secondary)]',
        muted: 'border-[var(--border)] bg-transparent text-[var(--fg-muted)]',
        violet: 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300',
        blue: 'border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300',
        emerald: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        amber: 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
        rose: 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
        cyan: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
