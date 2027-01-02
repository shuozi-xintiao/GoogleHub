export type WallpaperMode = 'sea' | 'plain' | 'custom';

export interface Wallpaper {
  mode: WallpaperMode;
  strength: number;
  file?: File;
}

export const initialWallpaper: Wallpaper = { mode: 'sea', strength: 48 };

export function wallpaperData(value?: Wallpaper): Promise<Wallpaper> {
  return new Promise((resolve, reject) => {
    const connection = indexedDB.open('googlehub-appearance', 1);
    connection.onupgradeneeded = () => connection.result.createObjectStore('preferences');
    connection.onerror = () => reject(connection.error);
    connection.onsuccess = () => {
      const database = connection.result;
      const transaction = database.transaction('preferences', value ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('preferences');
      const request = value ? store.put(value, 'wallpaper') : store.get('wallpaper');
      transaction.oncomplete = () => {
        database.close();
        resolve(value ?? request.result ?? initialWallpaper);
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error);
      };
    };
  });
}

export function isMovie(file: File) {
  return file.type === 'video/mp4' || /\.mp4$/i.test(file.name);
}

export async function checkWallpaper(file: File) {
  if (!isMovie(file) && !/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type)) {
    throw new Error('请选择 PNG、JPG、WebP、AVIF、GIF 或 MP4 文件');
  }
  const url = URL.createObjectURL(file);
  try {
    if (isMovie(file)) {
      await new Promise<void>((resolve, reject) => {
        const video = document.createElement('video');
        const finish = (ok: boolean) => {
          clearTimeout(timeout);
          video.onloadeddata = video.onerror = null;
          video.removeAttribute('src');
          video.load();
          if (ok) resolve();
          else reject(new Error('视频解码失败，请尝试 H.264 编码的 MP4'));
        };
        const timeout = window.setTimeout(() => finish(false), 15000);
        video.onloadeddata = () => finish(video.videoWidth > 0);
        video.onerror = () => finish(false);
        video.muted = true;
        video.src = url;
      });
    } else {
      const image = new Image();
      image.src = url;
      await image.decode();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
