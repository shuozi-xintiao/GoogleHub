'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { SPRING_SMOOTH } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  index?: number;
  onClick?: () => void;
}

/**
 * 零重渲染 60fps 黑白镜面高光卡片（hover 时跟随鼠标滑动单色径向光晕）
 */
export function SpotlightCard({
  children,
  className,
  index = 0,
  onClick,
}: SpotlightCardProps) {
  const ref = React.useRef<HTMLDivElement>(null);

  const handleMouseMove = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  }, []);

  return (
    <motion.div
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        ...SPRING_SMOOTH,
        delay: Math.min(index * 0.035, 0.28),
      }}
      whileHover={{ y: -2 }}
      className={cn('hub-spotlight-card', className)}
    >
      {children}
    </motion.div>
  );
}
