'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

const HORIZON_ECG_PATH =
  'M 0 110 L 340 110 L 372 110 L 386 98 L 400 110 L 424 110 L 438 128 L 460 32 L 484 188 L 506 84 L 522 110 L 552 110 L 568 96 L 584 110 L 660 110 L 1000 110 L 1034 110 L 1048 98 L 1062 110 L 1086 110 L 1100 128 L 1122 32 L 1146 188 L 1168 84 L 1184 110 L 1214 110 L 1230 96 L 1246 110 L 1600 110';

/**
 * 极简建筑感黑白背景：径向渐隐点阵 + 实时低对比度 ECG 心电地平线脉冲
 */
export function EcgAmbient({
  active = false,
  className,
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none absolute inset-0 overflow-hidden',
        className
      )}
    >
      {/* 径向渐隐微点阵 */}
      <div className="hub-dot-grid absolute inset-0" />

      {/* 极细水平光晕中轴 */}
      <div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[260px]"
        style={{
          maskImage:
            'radial-gradient(ellipse 72% 80% at 50% 50%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 72% 80% at 50% 50%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 55%, transparent 100%)',
        }}
      >
        <svg
          viewBox="0 0 1600 220"
          preserveAspectRatio="none"
          className="w-full h-full text-[var(--fg)]"
        >
          {/* 静息底线 */}
          <path
            d={HORIZON_ECG_PATH}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="opacity-[0.055] dark:opacity-[0.08]"
          />

          {/* 扫描高光脉冲 */}
          <motion.path
            d={HORIZON_ECG_PATH}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="190 1550"
            initial={{ strokeDashoffset: 1740 }}
            animate={{ strokeDashoffset: -190 }}
            transition={{
              duration: active ? 2.1 : 5.4,
              repeat: Infinity,
              ease: 'linear',
            }}
            className={cn(
              active
                ? 'opacity-[0.26] dark:opacity-[0.38]'
                : 'opacity-[0.14] dark:opacity-[0.22]'
            )}
          />
        </svg>
      </div>
    </div>
  );
}
