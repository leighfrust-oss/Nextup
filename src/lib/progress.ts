import type { Item } from './types';

export function episodesIn(item: Item, season: number): number | undefined {
  return item.seasons?.find((s) => s.n === season)?.eps;
}

export function formatProgress(item: Item): string {
  if (item.type !== 'tv') return 'Movie';
  const p = item.progress;
  if (!p || (p.season === 1 && p.episode === 0)) return 'Not started';
  const total = episodesIn(item, p.season);
  return total ? `S${p.season} E${p.episode} of ${total}` : `S${p.season} E${p.episode}`;
}

/** The progress after watching one more episode, and whether that finishes an ended series. */
export function advance(item: Item): { progress: { season: number; episode: number }; finished: boolean } {
  const cur = item.progress ?? { season: 1, episode: 0 };
  const total = episodesIn(item, cur.season);
  const seasons = item.seasons ?? [];
  const lastSeason = seasons.length ? Math.max(...seasons.map((s) => s.n)) : undefined;

  let next = { season: cur.season, episode: cur.episode + 1 };
  if (total !== undefined && cur.episode + 1 > total) {
    const following = seasons.filter((s) => s.n > cur.season).sort((a, b) => a.n - b.n)[0];
    if (following) next = { season: following.n, episode: 1 };
    else next = { season: cur.season, episode: total };
  }

  const ended = item.tvStatus === 'Ended' || item.tvStatus === 'Canceled';
  const finished =
    ended &&
    lastSeason !== undefined &&
    next.season === lastSeason &&
    next.episode === (episodesIn(item, lastSeason) ?? Infinity) &&
    (cur.season !== next.season || cur.episode !== next.episode || total !== undefined);
  return { progress: next, finished };
}
