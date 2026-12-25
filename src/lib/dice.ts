import type { DiceFilters, Summary } from './types';
import { todayStr } from './dates';
import { ANIMATION_GENRE } from './style';

export interface DiscoverPage {
  page: number;
  totalPages: number;
  totalResults: number;
  results: Summary[];
}

export type FetchDiscover = (params: Record<string, string | number>) => Promise<DiscoverPage>;

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small seeded random number generator, so a roll can be reproduced from a seed (used by the tests). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeFilters(f: DiceFilters): DiceFilters {
  const yearFrom = Math.min(f.yearFrom, f.yearTo);
  const yearTo = Math.max(f.yearFrom, f.yearTo);
  // Animation is now chosen with the Style filter. An older saved "Animation" genre
  // becomes that style, so the two settings can never contradict each other.
  let style = f.style ?? 'any';
  let genre = f.genre;
  if (genre === ANIMATION_GENRE) {
    genre = null;
    if (style === 'any') style = 'animation';
  }
  return { ...f, yearFrom, yearTo, genre, style };
}

/** TMDB discover parameters for one page of the dice pool. Never includes unreleased movies. */
export function discoverParams(
  filters: DiceFilters,
  ctx: { region: string; providers: number[]; today?: string },
  page: number,
): Record<string, string | number> {
  const f = normalizeFilters(filters);
  const today = ctx.today ?? todayStr();
  const lastDay = `${f.yearTo}-12-31`;
  const params: Record<string, string | number> = {
    sort_by: 'popularity.desc',
    include_adult: 'false',
    include_video: 'false',
    'primary_release_date.gte': `${f.yearFrom}-01-01`,
    'primary_release_date.lte': lastDay < today ? lastDay : today,
    'vote_count.gte': f.minVotes,
    page,
  };
  // TMDB treats a comma between genre ids as AND.
  const withGenres = [f.genre, f.style === 'animation' ? ANIMATION_GENRE : null].filter((g): g is number => !!g);
  if (withGenres.length > 0) params.with_genres = withGenres.join(',');
  if (f.style === 'live') params.without_genres = ANIMATION_GENRE;
  if (f.maxRuntime) params['with_runtime.lte'] = f.maxRuntime;
  if (f.language) params.with_original_language = f.language;
  if (f.onlyMyServices && ctx.providers.length > 0) {
    params.with_watch_providers = ctx.providers.join('|');
    params.watch_region = ctx.region;
    params.with_watch_monetization_types = 'flatrate';
  }
  return params;
}

export class NoMatchError extends Error {
  constructor() {
    super('No movies match these filters. Try more years, a lower popularity bar, or fewer filters.');
  }
}

/**
 * Pick a random movie from the pool without downloading it: ask TMDB how many pages
 * match, jump to a random page (TMDB caps discover at 500 pages), then pick a random
 * movie on it. With a seed the same inputs always give the same pick.
 */
export async function rollMovie(opts: {
  filters: DiceFilters;
  region: string;
  providers: number[];
  exclude: Set<number>;
  fetchPage: FetchDiscover;
  seed?: string;
  today?: string;
}): Promise<Summary> {
  const rng = opts.seed ? mulberry32(hashString(opts.seed)) : Math.random;
  const ctx = { region: opts.region, providers: opts.providers, today: opts.today };
  const first = await opts.fetchPage(discoverParams(opts.filters, ctx, 1));
  if (first.totalResults === 0) throw new NoMatchError();

  const pages = Math.max(1, Math.min(first.totalPages, 500));
  const usable = (list: Summary[]) => list.filter((m) => m.posterPath && !opts.exclude.has(m.id));

  for (let attempt = 0; attempt < 6; attempt++) {
    const page = 1 + Math.floor(rng() * pages);
    const data = page === 1 ? first : await opts.fetchPage(discoverParams(opts.filters, ctx, page));
    const candidates = usable(data.results);
    if (candidates.length > 0) return candidates[Math.floor(rng() * candidates.length)];
  }

  const fallback = usable(first.results);
  if (fallback.length > 0) return fallback[Math.floor(rng() * fallback.length)];
  throw new NoMatchError();
}
