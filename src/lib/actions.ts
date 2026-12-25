import type { Item, Status, Summary } from './types';
import { makeId, yearOf } from './types';
import { getState, removeItem, restoreItem, updateItem, upsertNew } from './store';
import { refreshItem } from './refresh';
import { toast } from './toast';
import { advance } from './progress';

export const STATUS_LABEL: Record<Status, string> = {
  watchlist: 'Watchlist',
  watching: 'Watching',
  watched: 'Watched',
};

/** Add a TMDB result to the library with reminders on, then fill in its details in the background. */
export function addFromSummary(s: Summary, status: Status = 'watchlist'): Item {
  const id = makeId(s.type, s.id);
  const existing = getState().items[id];
  if (existing && !existing.deletedAt) {
    toast(`"${existing.title}" is already in your library`);
    return existing;
  }
  const item = upsertNew({
    id,
    tmdbId: s.id,
    type: s.type,
    title: s.title,
    year: yearOf(s.date),
    posterPath: s.posterPath,
    overview: s.overview,
    releaseDate: s.date,
    status,
    remind: true,
  });
  toast(`Added "${item.title}" to ${STATUS_LABEL[status]}`, { label: 'Undo', onClick: () => removeItem(item.id) });
  void refreshItem(id);
  return item;
}

export function removeWithUndo(id: string): void {
  const item = getState().items[id];
  if (!item) return;
  removeItem(id);
  toast(`Removed "${item.title}"`, { label: 'Undo', onClick: () => restoreItem(id) });
}

/** Mark one more episode watched. Moves a watchlist title to Watching, and offers Watched at the end. */
export function stepEpisode(item: Item): void {
  const { progress, finished } = advance(item);
  updateItem(item.id, { progress, status: item.status === 'watchlist' ? 'watching' : item.status });
  if (finished) {
    toast(`You've reached the end of "${item.title}"`, {
      label: 'Mark watched',
      onClick: () => updateItem(item.id, { status: 'watched' }),
    });
  }
}
