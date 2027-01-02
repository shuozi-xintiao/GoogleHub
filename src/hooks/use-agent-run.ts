'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

export function useAgentRun() {
  const current = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
  }, []);

  const stop = () => {
    current.current?.abort();
    current.current = null;
    setRunning(false);
  };

  const run = async (task: (signal: AbortSignal) => Promise<void>) => {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setRunning(true);
    try {
      await task(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(error instanceof Error ? error.message : '执行失败');
      }
    } finally {
      if (current.current === controller) {
        current.current = null;
        setRunning(false);
      }
    }
  };

  return { running, run, stop };
}
