import { useTranslate } from '@/lib/locale';
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAgentStore } from '@/store/use-agent-store';
import { checkWallpaper, initialWallpaper, isMovie, wallpaperData, type Wallpaper } from '@/lib/wallpaper';
import { CodeSea } from './code-sea';
import { IconButton, Toggle } from './common';

export function useWallpaper() {
  const tr = useTranslate();
  const [current, setCurrent] = useState(initialWallpaper);
  useEffect(() => {
    let disposed = false;
    void wallpaperData().then((saved) => {
      if (!disposed) setCurrent(saved);
    }).catch(() => { if (!disposed) toast.error(tr('本地外观设置读取失败')); });
    return () => { disposed = true; };
  }, [tr]);
  const save = async (value: Wallpaper) => {
    try {
      await wallpaperData(value);
      setCurrent(value);
      return true;
    } catch {
      toast.error(tr('背景保存失败，请检查可用存储空间'));
      return false;
    }
  };
  return { current, save };
}

export type AppearanceState = ReturnType<typeof useWallpaper>;

function LocalMedia({ file }: { file: File }) {
  const video = useRef<HTMLVideoElement>(null);
  const image = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    const player = video.current;
    const sync = () => {
      if (!player) return;
      if (document.hidden) player.pause();
      else void player.play().catch(() => {});
    };
    if (player) {
      player.muted = true;
      player.src = url;
      sync();
      document.addEventListener('visibilitychange', sync);
    } else if (image.current) {
      image.current.style.backgroundImage = 'url(' + url + ')';
    }
    return () => {
      document.removeEventListener('visibilitychange', sync);
      if (player) {
        player.pause();
        player.removeAttribute('src');
        player.load();
      }
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return isMovie(file) ? <video ref={video} muted autoPlay loop playsInline disablePictureInPicture/> : <div ref={image}/>;
}

export function Backdrop({ wallpaper, home }: { wallpaper: Wallpaper; home: boolean }) {
  const light = useAgentStore((state) => state.theme === 'light');
  if (wallpaper.mode === 'plain' || (!home && wallpaper.mode === 'sea')) return null;
  const custom = wallpaper.mode === 'custom' && wallpaper.file;
  return <div className={'backdrop' + (custom ? ' media' : '')} aria-hidden
    style={{ opacity: wallpaper.strength / 100 * (home ? 1 : .22) }}>
    {custom ? <LocalMedia file={custom}/> : <CodeSea light={light}/>}
  </div>;
}

export function Appearance({ state }: { state: AppearanceState }) {
  const tr = useTranslate();
  const { current, save } = state;
  const { theme, toggleTheme } = useAgentStore();
  const [busy, setBusy] = useState(false);
  const [strength, setStrength] = useState(current.strength);
  const file = useRef<HTMLInputElement>(null);
  const choose = async (selected: File) => {
    setBusy(true);
    try {
      await checkWallpaper(selected);
      await save({ mode: 'custom', file: selected, strength });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('文件读取失败'));
    } finally { setBusy(false); }
  };

  return <div className="fields">
    <div className="row">{tr('深色主题')}<Toggle label={tr('深色主题')} checked={theme === 'dark'} change={toggleTheme}/></div>
    <label>{tr('工作台背景')}<select value={current.mode} disabled={busy} onChange={(event) => {
      const mode = event.target.value as Wallpaper['mode'];
      if (mode === 'custom' && !current.file) file.current?.click();
      else void save({ ...current, mode, strength });
    }}>
      <option value="sea">{tr('代码海')}</option><option value="plain">{tr('纯色')}</option><option value="custom">{tr('本地图片 / MP4')}</option>
    </select></label>
    {current.file && <div className="row">
      <span className="file-name">{current.file.name}</span>
      <IconButton label={tr('移除文件')} onClick={() => void save({ mode: current.mode === 'plain' ? 'plain' : 'sea', strength })}><Trash2/></IconButton>
    </div>}
    <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,.mp4"
      onChange={(event) => {
        const selected = event.target.files?.[0];
        event.target.value = '';
        if (selected) void choose(selected);
      }}/>
    <button disabled={busy} className="outline" onClick={() => file.current?.click()}>
      <ImagePlus/>{busy ? tr('正在读取…') : tr('选择本地文件')}
    </button>
    {current.mode !== 'plain' && <label>{tr('背景强度 ·')} {strength}%
      <input type="range" min="5" max="100" value={strength} onChange={(event) => setStrength(Number(event.target.value))}
        onPointerUp={() => void save({ ...current, strength })}
        onKeyUp={() => void save({ ...current, strength })}/>
    </label>}
    <small>{tr('仅保存在此设备上。视频静音循环播放，不随配置备份导出。')}</small>
  </div>;
}
