'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

const PULSE_PATH = 'M 15 50 L 32 50 L 41 21 L 58 81 L 68 50 L 85 50';

/** GoogleHub 极简黑白脉搏波形标志 */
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
  if (!framed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        className={cn('shrink-0', className)}
        aria-label="GoogleHub"
      >
        <path
          d={PULSE_PATH}
          stroke="currentColor"
          strokeWidth={11}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? 'hub-pulse-path' : undefined}
        />
      </svg>
    );
  }

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[24%] bg-[#0d0d0f] text-white border border-black/10 dark:border-white/15 shadow-sm transition-all duration-300',
        interactive &&
          'hover:scale-105 hover:shadow-[0_0_0_4px_rgba(13,13,15,0.08)] dark:hover:shadow-[0_0_0_4px_rgba(255,255,255,0.12)] active:scale-95',
        animated && 'hub-pulse-frame',
        className
      )}
    >
      <svg
        width={Math.round(size * 0.78)}
        height={Math.round(size * 0.78)}
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden="true"
      >
        <path
          d={PULSE_PATH}
          stroke="currentColor"
          strokeWidth={10.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? 'hub-pulse-path' : undefined}
        />
      </svg>
    </span>
  );
}

/** 呼吸感脉搏加载指示器 */
export function PulseLoader({
  size = 18,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={cn('shrink-0 text-[var(--fg)]', className)}
      aria-label="处理中"
    >
      <path
        d={PULSE_PATH}
        stroke="currentColor"
        strokeWidth={10}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.18}
      />
      <path
        d={PULSE_PATH}
        stroke="currentColor"
        strokeWidth={10.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="hub-pulse-stream"
      />
    </svg>
  );
}
