'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface ThinkingSliderStop {
  value: string;
  label: string;
}

export interface ThinkingSliderProps {
  stops: ThinkingSliderStop[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/**
 * 紧凑型黑白质感「思考等级拉条」
 * 支持拖拽滑动、点击刻度直达与键盘左右方向键微调
 */
export function ThinkingSlider({
  stops,
  value,
  onChange,
  className,
}: ThinkingSliderProps) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);

  if (stops.length < 2) return null;

  const rawIndex = stops.findIndex((s) => s.value === value);
  const activeIndex = rawIndex >= 0 ? rawIndex : stops.length - 1;
  const pct = (activeIndex / (stops.length - 1)) * 100;

  const pickByClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const idx = Math.round(ratio * (stops.length - 1));
    if (stops[idx] && stops[idx].value !== value) {
      onChange(stops[idx].value);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    pickByClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    pickByClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.min(stops.length - 1, activeIndex + 1);
      onChange(stops[next].value);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const prev = Math.max(0, activeIndex - 1);
      onChange(stops[prev].value);
    }
  };

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] select-none',
        className
      )}
      title={`思考等级：${stops[activeIndex].label}（拖动滑块或使用左右方向键切换）`}
    >
      <span className="text-[var(--fg-subtle)] whitespace-nowrap">思考</span>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="思考等级"
        aria-valuemin={0}
        aria-valuemax={stops.length - 1}
        aria-valuenow={activeIndex}
        aria-valuetext={stops[activeIndex].label}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="relative h-4 w-[58px] flex items-center cursor-pointer touch-none focus:outline-none"
      >
        {/* 轨道底槽 */}
        <div className="relative h-[3px] w-full rounded-full bg-[var(--fg)]/14 overflow-visible">
          {/* 激活填充条 */}
          <motion.div
            animate={{ width: `${pct}%` }}
            transition={SPRING_SNAPPY}
            className="h-full rounded-full bg-[var(--fg)]"
          />

          {/* 刻度小圆点 */}
          {stops.map((stop, idx) => {
            const left = (idx / (stops.length - 1)) * 100;
            const passed = idx <= activeIndex;
            return (
              <span
                key={stop.value}
                style={{ left: `${left}%` }}
                className={cn(
                  'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full transition-colors',
                  passed ? 'bg-[var(--fg)]' : 'bg-[var(--fg)]/22'
                )}
              />
            );
          })}

          {/* 物理弹簧滑块拇指 */}
          <motion.span
            animate={{ left: `${pct}%` }}
            transition={SPRING_SNAPPY}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-[var(--fg)] border-2 border-[var(--surface)] shadow-sm"
          />
        </div>
      </div>

      <span className="min-w-[24px] text-right font-medium text-[var(--fg)] whitespace-nowrap tabular-nums">
        {stops[activeIndex].label}
      </span>
    </div>
  );
}
