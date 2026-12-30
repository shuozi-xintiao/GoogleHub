import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ProgressProps {
  value: number;
  max?: number;
  className?: string;
  indicatorClassName?: string;
}

export function Progress({ value, max = 100, className, indicatorClassName }: ProgressProps) {
  const safeMax = max <= 0 ? 100 : max;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-active)]', className)}>
      <div
        className={cn(
          'h-full rounded-full bg-[var(--accent)] transition-all duration-300',
          indicatorClassName
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
