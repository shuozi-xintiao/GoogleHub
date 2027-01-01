'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { PulseMark } from '@/components/ui/pulse';

/** GoogleHub 黑白脉搏品牌标志（黑色圆角底 + 白色心跳） */
export function HubLogo({
  size = 28,
  framed = true,
  animated = false,
  interactive = false,
  className,
}: {
  size?: number;
  framed?: boolean;
  animated?: boolean;
  interactive?: boolean;
  className?: string;
}) {
  const variant = animated ? 'beat' : interactive ? 'retrace' : 'static';

  if (!framed) {
    return (
      <span className={cn('inline-flex shrink-0', interactive && 'group', className)}>
        <PulseMark size={size} variant={variant} strokeWidth={11} title="GoogleHub" />
      </span>
    );
  }

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[26%] bg-[#0d0d0f] text-white border border-black/10 dark:border-white/15 shadow-sm transition-transform duration-300',
        interactive && 'group hover:scale-105 active:scale-95',
        className
      )}
    >
      <PulseMark size={Math.round(size * 0.78)} variant={variant} strokeWidth={10.5} interval={5} />
    </span>
  );
}

/** 呼吸感脉搏加载指示器：高光沿图标路径循环流动 */
export function PulseLoader({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <PulseMark
      size={size}
      variant="loading"
      strokeWidth={10}
      className={cn('text-[var(--fg)]', className)}
      title="处理中"
    />
  );
}
