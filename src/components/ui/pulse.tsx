'use client';

import * as React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/** GoogleHub 品牌脉搏波形（与软件图标完全一致的几何路径） */
export const PULSE_PATH = 'M 15 50 L 32 50 L 41 21 L 58 81 L 68 50 L 85 50';

/** 横向长脉搏线：两侧平直 + 中央一次与图标同形的心跳 */
const PULSE_LINE_PATH = 'M 2 24 L 168 24 L 182 24 L 192 6 L 210 44 L 220 24 L 236 24 L 398 24';

export type PulseVariant = 'static' | 'draw' | 'beat' | 'loading' | 'retrace';

/**
 * 软件图标脉搏动效的统一原子组件
 * - static：静态图标
 * - draw：挂载时一笔画出
 * - beat：周期性重新画出一次心跳（呼吸感）
 * - loading：暗底轨道 + 高光段沿路径循环流动
 * - retrace：父级 `.group` 悬停时重新描一遍（纯 CSS，零重渲染）
 */
export function PulseMark({
  size = 18,
  variant = 'static',
  strokeWidth = 10.5,
  delay = 0,
  interval = 4.2,
  className,
  title,
}: {
  size?: number;
  variant?: PulseVariant;
  strokeWidth?: number;
  delay?: number;
  interval?: number;
  className?: string;
  title?: string;
}) {
  const reduce = useReducedMotion();
  const common = {
    d: PULSE_PATH,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={cn('shrink-0 overflow-visible', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {variant === 'static' || reduce ? (
        <path {...common} />
      ) : variant === 'draw' ? (
        <motion.path
          {...common}
          initial={{ pathLength: 0, opacity: 0.2 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.75, delay, ease: [0.65, 0, 0.35, 1] }}
        />
      ) : variant === 'beat' ? (
        <>
          <path {...common} opacity={0.22} />
          <motion.path
            {...common}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: [0, 1, 1], opacity: [1, 1, 0.35] }}
            transition={{
              duration: 1.35,
              times: [0, 0.55, 1],
              delay,
              repeat: Infinity,
              repeatDelay: interval,
              ease: 'easeInOut',
            }}
          />
        </>
      ) : variant === 'loading' ? (
        <>
          <path {...common} opacity={0.18} />
          <motion.path
            {...common}
            pathLength={100}
            strokeDasharray="28 72"
            initial={{ strokeDashoffset: 100 }}
            animate={{ strokeDashoffset: 0 }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
          />
        </>
      ) : (
        <path {...common} pathLength={100} className="hub-pulse-retrace" />
      )}
    </svg>
  );
}

/**
 * 横向品牌脉搏线：挂载时画出，之后周期性让一道高光沿心跳流过；
 * `nonce` 变化时立刻再跳一次，`active` 时持续高频跳动
 */
export function PulseLine({
  className,
  active = false,
  nonce = 0,
  accent = true,
}: {
  className?: string;
  active?: boolean;
  nonce?: number;
  accent?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <svg
      viewBox="0 0 400 50"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      className={cn('block h-5 w-40 overflow-visible', className)}
    >
      <motion.path
        d={PULSE_LINE_PATH}
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="text-[var(--border-strong)]"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1, ease: [0.65, 0, 0.35, 1] }}
      />
      {reduce ? null : (
        <motion.path
          key={nonce}
          d={PULSE_LINE_PATH}
          stroke="currentColor"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          pathLength={100}
          strokeDasharray="22 78"
          className={accent ? 'text-[var(--accent)]' : 'text-[var(--fg)]'}
          initial={{ strokeDashoffset: 100, opacity: 0 }}
          animate={{ strokeDashoffset: [100, 0], opacity: [0, 1, 1, 0] }}
          transition={{
            duration: active ? 0.95 : 1.6,
            times: [0, 1],
            opacity: { duration: active ? 0.95 : 1.6, times: [0, 0.15, 0.8, 1] },
            delay: nonce === 0 ? 0.9 : 0,
            repeat: Infinity,
            repeatDelay: active ? 0.15 : 3.4,
            ease: 'easeInOut',
          }}
        />
      )}
    </svg>
  );
}

/**
 * 画布顶部的脉搏进度条：执行中时，一枚与图标同形的小心跳沿顶部来回穿梭
 */
export function PulseProgress({ active, className }: { active: boolean; className?: string }) {
  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="pulse-progress"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className={cn('pointer-events-none absolute inset-x-0 top-0 z-20 h-6 overflow-hidden', className)}
          aria-hidden="true"
        >
          <div className="absolute inset-x-0 top-[11px] h-px bg-gradient-to-r from-transparent via-[var(--accent)]/35 to-transparent" />
          <motion.div
            className="absolute top-0 text-[var(--accent)]"
            initial={{ left: '-6%' }}
            animate={{ left: ['-6%', '104%'] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: [0.45, 0, 0.55, 1] }}
          >
            <PulseMark size={24} variant="static" strokeWidth={9} />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * 启动开屏：黑色圆角图标中一笔画出脉搏 → 轻微心跳放大 → 渐隐揭开主界面
 */
export function PulseSplash() {
  const reduce = useReducedMotion();
  const [visible, setVisible] = React.useState(true);

  React.useEffect(() => {
    const t = window.setTimeout(() => setVisible(false), reduce ? 200 : 1500);
    return () => window.clearTimeout(t);
  }, [reduce]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="pulse-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-[var(--shell)]"
        >
          <motion.div
            initial={{ scale: 0.86, opacity: 0 }}
            animate={{ scale: [0.86, 1, 1, 1.07, 1], opacity: 1 }}
            exit={{ scale: 1.18, opacity: 0 }}
            transition={{ duration: 1.3, times: [0, 0.3, 0.62, 0.78, 1], ease: 'easeOut' }}
            className="relative flex h-[88px] w-[88px] items-center justify-center rounded-[26%] bg-[#0d0d0f] text-white shadow-[0_24px_60px_-18px_rgba(0,0,0,0.55)]"
          >
            <motion.span
              className="absolute inset-0 rounded-[26%] border border-[var(--accent)]"
              initial={{ opacity: 0, scale: 1 }}
              animate={{ opacity: [0, 0.7, 0], scale: [1, 1, 1.45] }}
              transition={{ duration: 0.8, delay: 0.85, ease: 'easeOut' }}
            />
            <PulseMark size={62} variant="draw" delay={0.2} strokeWidth={10} />
          </motion.div>
          <motion.span
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.55 }}
            className="font-serif text-[20px] tracking-tight text-[var(--fg)]"
          >
            GoogleHub
          </motion.span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
