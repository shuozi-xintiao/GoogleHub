import { useState } from 'react';
import { ExternalLink, Gift, Star } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslate } from '@/lib/locale';
import { openExternalUrl } from '@/lib/desktop-bridge';
import { Modal } from './common';

const repository = 'https://github.com/shuozi-xintiao/GoogleHub';

export function StarGift() {
  const tr = useTranslate();
  const [stage, setStage] = useState<'closed' | 'invite' | 'reward'>('closed');
  const close = () => setStage('closed');
  const visit = async () => {
    const result = await openExternalUrl(repository).catch(() => ({ ok: false }));
    if (!result.ok) toast.error(tr('操作失败') + ' · ' + repository);
  };

  return <>
    <nav className="star-entry">
      <button title={tr('神秘礼物')} onClick={() => setStage('invite')}>
        <Star/><span>{tr('送一颗 Star')}</span><Gift size={16}/>
      </button>
    </nav>
    {stage !== 'closed' && <Modal title={tr('神秘礼物')} close={close}>
      <div className="star-gift" aria-live="polite">
        {stage === 'invite' ? <>
          <Gift/>
          <h3>{tr('喜欢 GoogleHub 吗？')}</h3>
          <p>{tr('去 GitHub 给项目点一颗 Star，回来确认后即可拆开神秘礼物。')}</p>
          <div className="tools">
            <button className="primary" onClick={visit}>{tr('前往 GitHub')}<ExternalLink size={14}/></button>
            <button className="outline" onClick={() => setStage('reward')}>{tr('我已点星，拆礼物')}</button>
          </div>
          <button className="quiet" onClick={close}>{tr('暂时不了')}</button>
        </> : <>
          <Star fill="currentColor"/>
          <h3>{tr('感谢你的 Star！')}</h3>
          <p>{tr('特朗普问程序员：“我给你一颗 Star，能换什么？”')}</p>
          <p>{tr('“一个分支。”')}</p>
          <strong>{tr('“太棒了！我一直想在 GitHub 开家分店。”')}</strong>
          <button className="primary" onClick={close}>{tr('笑纳了')}</button>
        </>}
      </div>
    </Modal>}
  </>;
}
