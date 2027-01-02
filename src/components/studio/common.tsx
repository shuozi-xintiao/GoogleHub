import { useTranslate, translate } from '@/lib/locale';
import { useEffect, useRef, type ReactNode } from 'react';
import { X, UsersRound, Blocks, Clock3, Layers3, MessagesSquare } from 'lucide-react';
import pulse from '@/data/pulse.json';
import { toast } from 'sonner';
import { copyToClipboard } from '@/lib/utils';
import { useAgentStore } from '@/store/use-agent-store';

export const pages = {
  chat: { name: '对话', icon: MessagesSquare },
  group: { name: '智能体群聊', icon: UsersRound },
  perks: { name: '权益中心', icon: Blocks },
  automations: { name: '自动化任务', icon: Clock3 },
  artifacts: { name: '作品库', icon: Layers3 },
};

export function Brand() {
  return <svg className="brand" viewBox={pulse.viewBox} fill="none" stroke="currentColor" strokeWidth={pulse.weight}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={pulse.path} pathLength="100"/>
  </svg>;
}

export function IconButton({ label, onClick, children, active = false }: {
  label: string; onClick: () => void; children: ReactNode; active?: boolean;
}) {
  return <button type="button" className={active ? 'icon selected' : 'icon'} aria-label={label} title={label} onClick={onClick}>{children}</button>;
}

export function Modal({ title, close, children }: {
  title: string; close: () => void; children: ReactNode;
}) {
  const tr = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={close}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className="modal">
      <header className="row"><h2 className="tools"><Brand/>{title}</h2><IconButton label={tr('关闭')} onClick={close}><X /></IconButton></header>
      {children}
    </section>
  </dialog>;
}

export function PageTitle({ title, description, children }: {
  title: string; description: string; children?: ReactNode;
}) {
  return <div className="row page-title">
    <div><h1 className="tools"><Brand/>{title}</h1><p>{description}</p></div>
    {children}
  </div>;
}

export function Toggle({ checked, label, change }: {
  checked: boolean; label: string; change: (value: boolean) => void;
}) {
  return <button type="button" className="switch" role="switch" aria-label={label}
    aria-checked={checked} onClick={() => change(!checked)} />;
}

export async function copy(text: string) {
  if (await copyToClipboard(text)) toast.success(translate('已复制'));
  else toast.error(translate('复制失败'));
}

export function newChat() {
  const store = useAgentStore.getState();
  store.selectSession(null);
  store.requestComposerFocus();
}

export function folderName(path: string) {
  return path.split(/[\\/]/).filter(Boolean).at(-1) || '';
}
