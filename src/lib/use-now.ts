'use client';

import * as React from 'react';

/** 仅在客户端挂载后返回当前时间戳，避免 SSR/CSR Hydration 不一致 */
export function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = React.useState<number | null>(null);

  React.useEffect(() => {
    setNow(Date.now());
    if (intervalMs <= 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return now;
}
