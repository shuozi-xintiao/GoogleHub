import { create } from 'zustand';
import { useAgentStore } from '@/store/use-agent-store';

interface Account {
  email?: string;
  signedIn?: boolean;
  loading: boolean;
  updated?: number;
}

export const useAccount = create<Account>(() => ({ loading: false }));

export async function refreshAccount() {
  const api = window.electronAPI;
  if (!api || useAccount.getState().loading) return;
  useAccount.setState({ loading: true });
  try {
    const result = await api.agyUsage();
    useAgentStore.getState().setAgyUsage(result.items);
    useAccount.setState({ email: result.email, signedIn: result.signedIn, updated: Date.now() });
  } catch {
    useAgentStore.getState().setAgyUsage([]);
    useAccount.setState({ email: undefined, signedIn: undefined, updated: undefined });
  } finally {
    useAccount.setState({ loading: false });
  }
}
