import { getState, patchMeta } from './store';
import { getDetail } from './tmdb';
import { detailToFields } from './tmdbMap';

let running = false;
let started = false;

/** Pull fresh dates, posters and next episodes from TMDB for one tracked title. */
export async function refreshItem(id: string): Promise<void> {
  const item = getState().items[id];
  if (!item || item.deletedAt || !item.tmdbId) return;
  try {
    patchMeta(id, detailToFields(await getDetail(item.type, item.tmdbId)));
  } catch {
    // Offline or token problems are surfaced elsewhere; keep the saved data.
  }
}

export async function refreshLibrary(): Promise<void> {
  if (running || !getState().settings.tmdbToken.trim()) return;
  running = true;
  try {
    const queue = Object.values(getState().items)
      .filter((i) => i.tmdbId && !i.deletedAt && i.status !== 'watched')
      .map((i) => i.id);
    const worker = async () => {
      for (;;) {
        const id = queue.shift();
        if (!id) return;
        await refreshItem(id);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    running = false;
  }
}

export function startRefreshLoop(): void {
  if (started) return;
  started = true;
  void refreshLibrary();
  window.setInterval(() => void refreshLibrary(), 6 * 3_600_000);
}
