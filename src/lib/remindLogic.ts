import type { Item } from './types';
import { addDays, fmtShort } from './dates';

export interface DueReminder {
  key: string;
  itemId: string;
  title: string;
  body: string;
  kind: 'auto' | 'custom';
  customId?: string;
  /** Too old to be useful: mark as handled without showing a notification. */
  silent: boolean;
}

export function atLocal(date: string, hhmm: string): Date {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, mi || 0, 0, 0);
}

function autoBody(item: Item, target: string, daysBefore: number): string {
  const when =
    daysBefore === 0 ? 'today' : daysBefore === 1 ? 'tomorrow' : `in ${daysBefore} days (${fmtShort(target)})`;
  if (item.type === 'movie') return `Releases ${when}`;
  const ep = item.nextEpisode;
  const label = ep ? `S${ep.season} E${ep.episode}${ep.name ? ` · ${ep.name}` : ''}` : 'New episode';
  return `${label} airs ${when}`;
}

const LATE_AUTO_MS = 36 * 3_600_000;
const LATE_CUSTOM_MS = 7 * 86_400_000;

export function computeDue(
  items: Item[],
  opts: { remindTime: string; remindDaysBefore: number },
  fired: Record<string, number>,
  now: Date,
): DueReminder[] {
  const out: DueReminder[] = [];
  for (const item of items) {
    if (item.deletedAt) continue;

    if (item.remind && item.status !== 'watched') {
      const target = item.type === 'movie' ? item.releaseDate : item.nextEpisode?.date;
      if (target) {
        const fireAt = atLocal(addDays(target, -opts.remindDaysBefore), opts.remindTime);
        const key = `auto|${item.id}|${target}|${opts.remindDaysBefore}`;
        if (!fired[key] && now >= fireAt) {
          out.push({
            key,
            itemId: item.id,
            title: item.title,
            body: autoBody(item, target, opts.remindDaysBefore),
            kind: 'auto',
            silent: now.getTime() - fireAt.getTime() > LATE_AUTO_MS,
          });
        }
      }
    }

    for (const r of item.customReminders ?? []) {
      if (r.fired) continue;
      const at = new Date(r.at);
      if (Number.isNaN(at.getTime())) continue;
      const key = `custom|${item.id}|${r.id}`;
      if (fired[key] || now < at) continue;
      out.push({
        key,
        itemId: item.id,
        title: item.title,
        body: r.label?.trim() || 'Time to watch',
        kind: 'custom',
        customId: r.id,
        silent: now.getTime() - at.getTime() > LATE_CUSTOM_MS,
      });
    }
  }
  return out;
}
