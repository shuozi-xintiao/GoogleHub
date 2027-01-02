import { createId } from '@/lib/utils';

interface LiveSource {
  path: string;
  content: string;
  language?: string;
}

export type LiveEvent = {
  id: string;
  cwd: string;
  source: LiveSource;
  paths: string[];
  phase: 'writing' | 'complete' | 'cancelled';
};

type Listener = (event: LiveEvent) => void;
const listeners = new Set<Listener>();

export function subscribeLiveCode(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function latestBlock(text: string) {
  const fences = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?$/gm;
  let pending: { marker: string; language: string; start: number } | undefined;
  let latest: LiveSource | undefined;
  for (const match of text.matchAll(fences)) {
    const [, marker, info] = match;
    if (!pending) {
      pending = { marker, language: info.trim().split(/\s/)[0].toLowerCase(), start: match.index + match[0].length + 1 };
    } else if (marker.startsWith(pending.marker) && !info.trim()) {
      const content = text.slice(pending.start, match.index).trimEnd();
      if (pending.language && content) latest = { path: '', language: pending.language, content };
      pending = undefined;
    }
  }
  if (pending?.language && pending.start < text.length) {
    latest = { path: '', language: pending.language, content: text.slice(pending.start) };
  }
  if (!latest && /^\s*(?:<!doctype html|<html[\s>])/i.test(text)) {
    latest = { path: '', language: 'html', content: text };
  }
  if (latest?.language && /^(sh|bash|shell|cmd|ps1|powershell|text|log|terminal|console|zsh)$/.test(latest.language)) return;
  return latest;
}

export async function followCode(cwd: string, signal: AbortSignal, watch: boolean) {
  const api = window.electronAPI;
  const id = createId('follow');
  const changed = new Set<string>();
  let latest: LiveSource | undefined;
  let lastTime = 0;
  let closed = false;
  let finishing = false;
  const publish = (phase: LiveEvent['phase']) => {
    if (!latest) return;
    const event = { id, cwd, source: latest, paths: [...changed], phase };
    listeners.forEach(listener => listener(event));
  };
  const receive = (source: LiveSource) => {
    if (closed || signal.aborted || (latest?.path === source.path && latest.content === source.content)) return;
    if (source.path) {
      changed.delete(source.path);
      changed.add(source.path);
    }
    latest = source;
    publish('writing');
  };
  const unsubscribe = api?.onWorkspaceSource(event => {
    if (event.id === id) receive({ path: event.path, content: event.content });
  });
  const watching = api && cwd && watch && !signal.aborted
    ? await api.watchWorkspace({ id, cwd }).catch(() => false) : false;
  const finish = async (success: boolean) => {
    if (closed || finishing) return;
    finishing = true;
    signal.removeEventListener('abort', abort);
    if (watching) await api?.finishWorkspace({ id, abort: signal.aborted }).catch(() => {});
    closed = true;
    unsubscribe?.();
    publish(success && !signal.aborted ? 'complete' : 'cancelled');
  };
  const abort = () => { void finish(false); };
  if (signal.aborted) abort();
  else signal.addEventListener('abort', abort, { once: true });

  return {
    text(value: string, final = false) {
      if (changed.size || closed || signal.aborted) return;
      const now = performance.now();
      if (!final && now - lastTime < 70) return;
      lastTime = now;
      const source = latestBlock(value);
      if (source) receive(source);
    },
    finish,
  };
}
