import { describe, expect, it } from 'vitest';
import type { DiceFilters, Item } from './types';
import { addDays, dateBadge, daysUntil, diffDays, monthGrid } from './dates';
import { mergeItems } from './merge';
import { computeDue } from './remindLogic';
import { discoverParams, hashString, mulberry32, rollMovie, type DiscoverPage } from './dice';
import { mapDetail, mapSummary, regionReleaseDate } from './tmdbMap';
import { buildEvents, groupUpcoming } from './events';
import { advance, formatProgress } from './progress';
import { parseBackup } from './backup';
import { matchesStyle } from './style';

const base = (over: Partial<Item>): Item => ({
  id: 'movie-1',
  type: 'movie',
  title: 'Test',
  status: 'watchlist',
  remind: true,
  customReminders: [],
  addedAt: 1,
  updatedAt: 1,
  ...over,
});

describe('dates', () => {
  it('counts whole days without time zone drift', () => {
    expect(diffDays('2026-12-24', '2026-12-25')).toBe(1);
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysUntil('2026-12-24', new Date(2026, 11, 24, 23, 59))).toBe(0);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('labels badges', () => {
    const now = new Date(2026, 11, 24, 10);
    expect(dateBadge('2026-12-24', now)).toEqual({ label: 'Today', tone: 'today' });
    expect(dateBadge('2026-12-25', now)).toEqual({ label: 'Tomorrow', tone: 'soon' });
    expect(dateBadge('2026-12-20', now).tone).toBe('past');
    expect(dateBadge('2027-03-01', now).tone).toBe('later');
  });

  it('builds a six week month grid starting on Sunday', () => {
    const cells = monthGrid(2026, 11);
    expect(cells).toHaveLength(42);
    expect(new Date(cells[0].date + 'T00:00:00').getDay()).toBe(0);
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
  });
});

describe('merge', () => {
  it('lets the newer copy win and queues local-only items', () => {
    const local = { a: base({ id: 'a', updatedAt: 5 }), b: base({ id: 'b', updatedAt: 9 }), c: base({ id: 'c' }) };
    const remote = [base({ id: 'a', updatedAt: 7, title: 'remote' }), base({ id: 'b', updatedAt: 3 })];
    const res = mergeItems(local, remote, true);
    expect(res.items.a.title).toBe('remote');
    expect(res.changed).toEqual(['a']);
    expect(res.toPush.sort()).toEqual(['b', 'c']);
  });

  it('does not queue local-only items for a single realtime row', () => {
    const res = mergeItems({ c: base({ id: 'c' }) }, [base({ id: 'z' })], false);
    expect(res.toPush).toEqual([]);
    expect(res.changed).toEqual(['z']);
  });

  it('keeps a delete that is newer than the other copy', () => {
    const res = mergeItems({ a: base({ id: 'a', updatedAt: 2 }) }, [base({ id: 'a', updatedAt: 6, deletedAt: 6 })], true);
    expect(res.items.a.deletedAt).toBe(6);
  });
});

describe('reminders', () => {
  const opts = { remindTime: '09:00', remindDaysBefore: 0 };

  it('fires on release day at the chosen time, once', () => {
    const item = base({ releaseDate: '2026-12-25' });
    expect(computeDue([item], opts, {}, new Date(2026, 11, 25, 8, 59))).toHaveLength(0);
    const due = computeDue([item], opts, {}, new Date(2026, 11, 25, 9, 1));
    expect(due).toHaveLength(1);
    expect(due[0].silent).toBe(false);
    expect(due[0].body).toBe('Releases today');
    expect(computeDue([item], opts, { [due[0].key]: 1 }, new Date(2026, 11, 25, 9, 2))).toHaveLength(0);
  });

  it('respects days before and handles series episodes', () => {
    const tv = base({
      id: 'tv-2',
      type: 'tv',
      nextEpisode: { date: '2026-12-26', season: 2, episode: 5 },
    });
    const due = computeDue([tv], { remindTime: '09:00', remindDaysBefore: 1 }, {}, new Date(2026, 11, 25, 9, 5));
    expect(due[0].body).toContain('S2 E5');
    expect(due[0].body).toContain('tomorrow');
  });

  it('marks very old reminders silent and skips watched or deleted titles', () => {
    const old = base({ releaseDate: '2026-01-01' });
    expect(computeDue([old], opts, {}, new Date(2026, 11, 25))[0].silent).toBe(true);
    expect(computeDue([base({ releaseDate: '2026-12-25', status: 'watched' })], opts, {}, new Date(2026, 11, 25, 10))).toHaveLength(0);
    expect(computeDue([base({ releaseDate: '2026-12-25', deletedAt: 5 })], opts, {}, new Date(2026, 11, 25, 10))).toHaveLength(0);
  });

  it('fires custom reminders when their time passes', () => {
    const item = base({ remind: false, customReminders: [{ id: 'r1', at: '2026-12-25T20:00', fired: false, label: 'Movie night' }] });
    expect(computeDue([item], opts, {}, new Date(2026, 11, 25, 19, 59))).toHaveLength(0);
    const due = computeDue([item], opts, {}, new Date(2026, 11, 25, 20, 1));
    expect(due[0].kind).toBe('custom');
    expect(due[0].body).toBe('Movie night');
  });
});

describe('dice', () => {
  const filters: DiceFilters = {
    yearFrom: 2000, yearTo: 2026, minVotes: 300, genre: null, style: 'any', maxRuntime: null,
    language: '', onlyMyServices: false, skipWatched: true,
  };

  const pool = (page: number): DiscoverPage => ({
    page,
    totalPages: 40,
    totalResults: 800,
    results: Array.from({ length: 20 }, (_, i) => ({
      type: 'movie' as const, id: page * 100 + i, title: `M${page}-${i}`, posterPath: '/p.jpg',
      overview: '', voteAverage: 7, voteCount: 999, popularity: 1,
    })),
  });
  const fetchPage = async (p: Record<string, string | number>) => pool(Number(p.page));

  it('never asks for unreleased movies and swaps reversed years', () => {
    const p = discoverParams({ ...filters, yearFrom: 2026, yearTo: 2000 }, { region: 'PH', providers: [], today: '2026-12-24' }, 3);
    expect(p['primary_release_date.gte']).toBe('2000-01-01');
    expect(p['primary_release_date.lte']).toBe('2026-12-24');
    expect(p.page).toBe(3);
    expect(discoverParams({ ...filters, yearTo: 2010 }, { region: 'PH', providers: [], today: '2026-12-24' }, 1)['primary_release_date.lte']).toBe('2010-12-31');
  });

  it('turns the style filter into TMDB genre parameters', () => {
    const ctx = { region: 'PH', providers: [], today: '2026-12-24' };
    const any = discoverParams(filters, ctx, 1);
    expect(any.with_genres).toBeUndefined();
    expect(any.without_genres).toBeUndefined();
    const anim = discoverParams({ ...filters, style: 'animation' }, ctx, 1);
    expect(anim.with_genres).toBe('16');
    expect(anim.without_genres).toBeUndefined();
    const live = discoverParams({ ...filters, style: 'live' }, ctx, 1);
    expect(live.without_genres).toBe(16);
    expect(live.with_genres).toBeUndefined();
    // A chosen genre combines with the style (comma means AND on TMDB).
    expect(discoverParams({ ...filters, genre: 35, style: 'animation' }, ctx, 1).with_genres).toBe('35,16');
    const liveComedy = discoverParams({ ...filters, genre: 35, style: 'live' }, ctx, 1);
    expect(liveComedy.with_genres).toBe('35');
    expect(liveComedy.without_genres).toBe(16);
  });

  it('never lets an old saved Animation genre contradict the style', () => {
    const ctx = { region: 'PH', providers: [], today: '2026-12-24' };
    const old = discoverParams({ ...filters, genre: 16, style: 'any' }, ctx, 1);
    expect(old.with_genres).toBe('16');
    const clash = discoverParams({ ...filters, genre: 16, style: 'live' }, ctx, 1);
    expect(clash.with_genres).toBeUndefined();
    expect(clash.without_genres).toBe(16);
  });

  it('matches titles by style', () => {
    expect(matchesStyle(true, 'any')).toBe(true);
    expect(matchesStyle(false, 'any')).toBe(true);
    expect(matchesStyle(true, 'animation')).toBe(true);
    expect(matchesStyle(false, 'animation')).toBe(false);
    expect(matchesStyle(false, 'live')).toBe(true);
    expect(matchesStyle(true, 'live')).toBe(false);
  });

  it('adds streaming filters only when asked and services are chosen', () => {
    const on = discoverParams({ ...filters, onlyMyServices: true }, { region: 'PH', providers: [8, 337], today: '2026-12-24' }, 1);
    expect(on.with_watch_providers).toBe('8|337');
    expect(on.watch_region).toBe('PH');
    const none = discoverParams({ ...filters, onlyMyServices: true }, { region: 'PH', providers: [], today: '2026-12-24' }, 1);
    expect(none.with_watch_providers).toBeUndefined();
  });

  it('gives the same pick for the same seed and respects exclusions', async () => {
    const a = await rollMovie({ filters, region: 'PH', providers: [], exclude: new Set(), fetchPage, seed: '2026-12-24' });
    const b = await rollMovie({ filters, region: 'PH', providers: [], exclude: new Set(), fetchPage, seed: '2026-12-24' });
    expect(a.id).toBe(b.id);
    const c = await rollMovie({ filters, region: 'PH', providers: [], exclude: new Set([a.id]), fetchPage, seed: '2026-12-24' });
    expect(c.id).not.toBe(a.id);
  });

  it('is spread across the pool and the rng is stable', async () => {
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      seen.add((await rollMovie({ filters, region: 'PH', providers: [], exclude: new Set(), fetchPage })).id);
    }
    expect(seen.size).toBeGreaterThan(30);
    expect(mulberry32(hashString('x'))()).toBe(mulberry32(hashString('x'))());
  });

  it('reports an empty pool clearly', async () => {
    const empty = async (): Promise<DiscoverPage> => ({ page: 1, totalPages: 0, totalResults: 0, results: [] });
    await expect(rollMovie({ filters, region: 'PH', providers: [], exclude: new Set(), fetchPage: empty })).rejects.toThrow(/No movies match/);
  });
});

describe('tmdb mapping', () => {
  it('maps search results and ignores people', () => {
    expect(mapSummary({ media_type: 'person', id: 1, name: 'X' })).toBeNull();
    const m = mapSummary({ media_type: 'tv', id: 5, name: 'Show', first_air_date: '2025-01-02', poster_path: '/a.jpg' });
    expect(m).toMatchObject({ type: 'tv', title: 'Show', date: '2025-01-02' });
    expect(mapSummary({ id: 7, title: 'Film', release_date: '' }, 'movie')?.date).toBeUndefined();
  });

  it('prefers the regional theatrical date', () => {
    const raw = {
      release_dates: { results: [{ iso_3166_1: 'PH', release_dates: [{ type: 4, release_date: '2026-01-01T00:00:00Z' }, { type: 3, release_date: '2026-11-20T00:00:00Z' }] }] },
    };
    expect(regionReleaseDate(raw, 'PH')).toBe('2026-11-20');
    expect(regionReleaseDate(raw, 'US')).toBeUndefined();
  });

  it('maps series details with next episode, seasons and providers', () => {
    const d = mapDetail('tv', {
      id: 9, name: 'Show', first_air_date: '2024-05-01', status: 'Returning Series',
      next_episode_to_air: { air_date: '2026-12-30', season_number: 3, episode_number: 2, name: 'Two' },
      seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 8 }, { season_number: 2, episode_count: 10 }],
      genres: [{ name: 'Drama' }], episode_run_time: [45],
      'watch/providers': { results: { PH: { flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg' }], link: 'https://x' } } },
    }, 'PH');
    expect(d.nextEpisode).toEqual({ date: '2026-12-30', season: 3, episode: 2, name: 'Two' });
    expect(d.seasons).toEqual([{ n: 1, eps: 8 }, { n: 2, eps: 10 }]);
    expect(d.providers.flatrate[0].name).toBe('Netflix');
    expect(d.runtime).toBe(45);
  });
});

describe('upcoming and calendar', () => {
  const today = '2026-12-24';
  const items = [
    base({ id: 'a', title: 'A', releaseDate: '2026-12-24' }),
    base({ id: 'b', title: 'B', releaseDate: '2026-12-28' }),
    base({ id: 'c', title: 'C', releaseDate: '2027-06-01' }),
    base({ id: 'd', title: 'D', releaseDate: '2026-12-20' }),
    base({ id: 'e', title: 'E', releaseDate: '2025-01-01' }),
    base({ id: 'f', title: 'F', releaseDate: '2026-12-30', status: 'watched' }),
    base({ id: 'g', title: 'G', type: 'tv', releaseDate: '2020-01-01', nextEpisode: { date: '2027-01-10', season: 2, episode: 1 } }),
  ];

  it('groups into buckets, skipping watched and very old titles', () => {
    const groups = groupUpcoming(items, today);
    expect(groups.map((g) => g.key)).toEqual(['today', 'week', 'month', 'later', 'recent']);
    expect(groups.find((g) => g.key === 'month')?.entries.map((e) => e.item.id)).toEqual(['g']);
    expect(groups.find((g) => g.key === 'later')?.entries.map((e) => e.item.id)).toEqual(['c']);
    expect(groups.flatMap((g) => g.entries).some((e) => e.item.id === 'f' || e.item.id === 'e')).toBe(false);
  });

  it('includes unfired custom reminders on the calendar', () => {
    const withReminder = base({ id: 'r', remind: false, customReminders: [{ id: '1', at: '2026-12-31T20:00', fired: false }] });
    const ev = buildEvents([withReminder], today);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ date: '2026-12-31', kind: 'reminder' });
  });
});

describe('episode progress', () => {
  const show = base({
    type: 'tv',
    seasons: [{ n: 1, eps: 2 }, { n: 2, eps: 2 }],
    tvStatus: 'Ended',
    progress: { season: 1, episode: 1 },
  });

  it('rolls into the next season and reports the finish', () => {
    expect(formatProgress(show)).toBe('S1 E1 of 2');
    const a = advance(show);
    expect(a.progress).toEqual({ season: 1, episode: 2 });
    expect(a.finished).toBe(false);
    const b = advance({ ...show, progress: a.progress });
    expect(b.progress).toEqual({ season: 2, episode: 1 });
    const c = advance({ ...show, progress: { season: 2, episode: 1 } });
    expect(c.progress).toEqual({ season: 2, episode: 2 });
    expect(c.finished).toBe(true);
    expect(formatProgress(base({ type: 'tv' }))).toBe('Not started');
  });
});

describe('backup import', () => {
  it('normalises items and rejects other files', () => {
    const items = parseBackup(JSON.stringify({ items: [{ id: 'movie-1', type: 'movie', title: 'X' }, { nope: true }] }));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: 'watchlist', remind: true, customReminders: [] });
    expect(() => parseBackup('{"hello":1}')).toThrow(/Nextup backup/);
    expect(() => parseBackup('not json')).toThrow(/valid JSON/);
  });
});
