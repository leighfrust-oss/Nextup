import type { Item } from './types';
import { diffDays } from './dates';

/** The date that matters for a title: a movie's release, or a series' next episode / premiere. */
export function itemDate(item: Item, today: string): string | undefined {
  if (item.type === 'movie') return item.releaseDate || undefined;
  if (item.nextEpisode?.date) return item.nextEpisode.date;
  if (item.releaseDate && item.releaseDate >= today) return item.releaseDate;
  return undefined;
}

export function itemEventLabel(item: Item, today: string): string {
  if (item.type === 'movie') return 'Release';
  if (item.nextEpisode?.date) {
    const { season, episode } = item.nextEpisode;
    return `S${season} E${episode}`;
  }
  return item.releaseDate && item.releaseDate >= today ? 'Premiere' : '';
}

export interface CalEvent {
  date: string;
  item: Item;
  label: string;
  kind: 'release' | 'reminder';
}

export function buildEvents(items: Item[], today: string): CalEvent[] {
  const out: CalEvent[] = [];
  for (const item of items) {
    if (item.deletedAt) continue;
    if (item.status !== 'watched') {
      const date = itemDate(item, today);
      if (date) out.push({ date, item, label: itemEventLabel(item, today), kind: 'release' });
    }
    for (const r of item.customReminders ?? []) {
      if (r.fired || !r.at) continue;
      out.push({
        date: r.at.slice(0, 10),
        item,
        label: `Reminder ${r.at.slice(11, 16)}${r.label ? ` · ${r.label}` : ''}`,
        kind: 'reminder',
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.item.title.localeCompare(b.item.title));
}

export type BucketKey = 'today' | 'week' | 'month' | 'later' | 'recent';

export interface UpcomingEntry {
  item: Item;
  date: string;
  label: string;
}

export interface UpcomingGroup {
  key: BucketKey;
  title: string;
  entries: UpcomingEntry[];
}

const BUCKETS: { key: BucketKey; title: string }[] = [
  { key: 'today', title: 'Today' },
  { key: 'week', title: 'Next 7 days' },
  { key: 'month', title: 'Next 30 days' },
  { key: 'later', title: 'Later' },
  { key: 'recent', title: 'Recently out' },
];

export function groupUpcoming(items: Item[], today: string): UpcomingGroup[] {
  const map = new Map<BucketKey, UpcomingEntry[]>();
  for (const item of items) {
    if (item.deletedAt || item.status === 'watched') continue;
    const date = itemDate(item, today);
    if (!date) continue;
    const n = diffDays(today, date);
    let key: BucketKey | null;
    if (n < 0) key = n >= -14 ? 'recent' : null;
    else if (n === 0) key = 'today';
    else if (n <= 7) key = 'week';
    else if (n <= 30) key = 'month';
    else key = 'later';
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push({ item, date, label: itemEventLabel(item, today) });
    map.set(key, list);
  }
  return BUCKETS.map((b) => {
    const entries = map.get(b.key) ?? [];
    entries.sort((a, c) =>
      b.key === 'recent'
        ? c.date.localeCompare(a.date)
        : a.date.localeCompare(c.date) || a.item.title.localeCompare(c.item.title),
    );
    return { ...b, entries };
  }).filter((g) => g.entries.length > 0);
}
