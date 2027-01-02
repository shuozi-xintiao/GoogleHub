'use client';

import * as React from 'react';

/** 仅在客户端挂载后返回当前时间戳，避免 SSR/CSR Hydration 不一致 */
export function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = React.useState<number | null>(null);

  React.useEffect(() => {
    const tick = () => setNow(Date.now());
    const frame = window.requestAnimationFrame(tick);
    const timer = intervalMs > 0 ? window.setInterval(tick, intervalMs) : undefined;
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [intervalMs]);

  return now;
}
