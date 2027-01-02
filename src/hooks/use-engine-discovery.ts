'use client';

import { useEffect } from 'react';
import { refreshAccount } from '@/lib/google-account';
import { toast } from 'sonner';
import { useAgentStore } from '@/store/use-agent-store';
import {
  detectLocalEngines,
  fetchAgyModels,
  isElectronDesktop,
} from '@/lib/desktop-bridge';

export function useEngineDiscovery() {
  const hydrated = useAgentStore((state) => state.hasHydrated);
  const engine = useAgentStore((state) => state.engine);

  useEffect(() => {
    if (!hydrated || !isElectronDesktop()) return;
    let disposed = false;
    const discover = async () => {
      const detected = await detectLocalEngines();
      if (disposed) return;
      const store = useAgentStore.getState();
      store.setDetectedEngines(detected);
      if (!detected?.agy.installed) {
        if (store.engine === 'antigravity') store.setEngine('gemini-api');
        return;
      }

      void refreshAccount();
      const models = await fetchAgyModels();
      if (disposed) return;
      if (models.length) store.setAgyModels(models);
    };

    void discover().catch(() => {
      if (!disposed) toast.error('读取本地引擎信息失败');
    });
    return () => { disposed = true; };
  }, [hydrated, engine]);
}
