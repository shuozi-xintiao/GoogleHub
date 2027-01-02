'use client';

import { useSyncExternalStore } from 'react';
import { isElectronDesktop } from '@/lib/desktop-bridge';

const subscribe = () => () => {};
const serverSnapshot = () => false;

export function useDesktop() {
  return useSyncExternalStore(subscribe, isElectronDesktop, serverSnapshot);
}
