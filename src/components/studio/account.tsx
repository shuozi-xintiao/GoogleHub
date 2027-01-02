import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAccount, refreshAccount } from '@/lib/google-account';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { Modal } from './common';

function resetTime(value: string) {
  if (!value || Number.isNaN(Date.parse(value))) return '';
  return new Date(value).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function AccountBadge() {
  const [open, setOpen] = useState(false);
  const { email, signedIn, loading, updated } = useAccount();
  const { agyModel, agyUsage, detectedEngines } = useHub();
  const other = /claude|gpt/i.test(agyModel);
  const group = agyUsage.filter(item => /claude|gpt/i.test(item.group) === other && item.remainingPct !== null);
  const remaining = group.length ? Math.min(...group.map(item => item.remainingPct!)) : null;
  const label = email?.split('@')[0] || (signedIn ? '已登录' : 'Google 账号');
  const initials = label.split(/[._ -]+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  useEffect(() => {
    if (!detectedEngines?.agy.installed) return;
    const refresh = () => {
      if (!document.hidden && Date.now() - (useAccount.getState().updated ?? 0) > 60000) void refreshAccount();
    };
    const timer = setInterval(refresh, 180000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [detectedEngines]);

  return <>
    <button className="account-badge" title="Google 账号与 Antigravity 额度" onClick={() => setOpen(true)}>
      <b>{email ? initials : 'G'}</b><span>{label}</span>
      <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" fill="none" opacity=".18"/>
        {remaining !== null && <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" fill="none"
          transform="rotate(-90 12 12)" pathLength="100" strokeDasharray={remaining + ' 100'}/>}
      </svg>
      <small>{remaining !== null ? remaining + '%' : loading ? '…' : '—'}</small>
    </button>
    {open && <Modal title="Google 账号与额度" close={() => setOpen(false)}>
      <div className="fields">
        <div className="row"><strong>{email || (signedIn ? 'Google 已登录' : '未获取登录账号')}</strong>
          <button disabled={loading} onClick={() => void refreshAccount()}><RefreshCw size={15}/>{loading ? '刷新中' : '刷新'}</button>
        </div>
        <small>Antigravity 登录账号 · 与 Gemini API 的计费和限额分开</small>
        {Array.from(new Set(agyUsage.map(item => item.group))).map(name =>
          <section key={name} className="quota"><h3>{name}</h3>
            {agyUsage.filter(item => item.group === name).map(item => <div key={item.metric}>
              <div className="row"><span>{/week/i.test(item.metric) ? '每周' : /five hour|5h/i.test(item.metric) ? '五小时' : item.metric}</span>
                <strong>{item.remainingPct === null ? '暂不适用' : '剩余 ' + item.remainingPct + '%'}</strong></div>
              {item.remainingPct !== null && <progress max="100" value={item.remainingPct}/>}
              {item.resetAt && <small>{resetTime(item.resetAt)} 重置</small>}
            </div>)}
          </section>)}
        {!agyUsage.length && <p>{loading ? '正在读取额度…' : '未获取额度，请确认已安装并登录 Antigravity。'}</p>}
        {updated && <small>上次查询 {new Date(updated).toLocaleTimeString('zh-CN')} · 顶栏显示当前 Antigravity 模型组最低剩余比例</small>}
      </div>
    </Modal>}
  </>;
}
