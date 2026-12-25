import type {} from '../electron';

export const bridge = typeof window !== 'undefined' ? window.nextup : undefined;
export const isElectron = !!bridge;

/** Show a system notification: native in Electron, the browser one otherwise. */
export function notify(title: string, body: string, itemId?: string): void {
  if (bridge) {
    bridge.notify(title, body, itemId);
    return;
  }
  if (typeof Notification === 'undefined') return;
  const show = () => new Notification(title, { body });
  if (Notification.permission === 'granted') show();
  else if (Notification.permission !== 'denied') {
    void Notification.requestPermission().then((p) => {
      if (p === 'granted') show();
    });
  }
}

export function openExternal(url: string): void {
  if (bridge) bridge.openExternal(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Shrink an image file to a small JPEG data URL, so custom posters stay light to store and sync. */
export function resizeImage(file: File, maxWidth = 400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (!ctx) {
        reject(new Error('Could not process that image.'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image.'));
    };
    img.src = url;
  });
}
