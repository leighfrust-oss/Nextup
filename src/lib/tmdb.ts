import type { Detail, MediaType, Provider, Summary } from './types';
import { getState } from './store';
import { mapDetail, mapSummary } from './tmdbMap';
import type { DiscoverPage } from './dice';

const BASE = 'https://api.themoviedb.org/3';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;
type Params = Record<string, string | number | boolean | null | undefined>;

export type TmdbErrorCode = 'NO_TOKEN' | 'AUTH' | 'NETWORK' | 'HTTP';

export class TmdbError extends Error {
  constructor(
    public code: TmdbErrorCode,
    message: string,
  ) {
    super(message);
  }
}

async function get(path: string, params: Params = {}, signal?: AbortSignal): Promise<Raw> {
  const { tmdbToken, language } = getState().settings;
  const token = tmdbToken.trim();
  if (!token) throw new TmdbError('NO_TOKEN', 'Add your free TMDB token in Settings to load movies and series.');

  // The long "API Read Access Token" is a bearer token; the short "API Key" goes in the URL.
  const bearer = token.length > 40;
  const url = new URL(BASE + path);
  if (!bearer) url.searchParams.set('api_key', token);
  url.searchParams.set('language', language);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }

  let res: Response;
  try {
    res = await fetch(url, {
      signal,
      headers: bearer ? { Authorization: `Bearer ${token}`, accept: 'application/json' } : { accept: 'application/json' },
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new TmdbError('NETWORK', 'Could not reach TMDB. Check your internet connection.');
  }
  if (res.status === 401) {
    throw new TmdbError('AUTH', 'TMDB rejected your token. Copy the "API Read Access Token" again in Settings.');
  }
  if (!res.ok) throw new TmdbError('HTTP', `TMDB returned an error (${res.status}). Try again in a moment.`);
  return res.json();
}

export interface ListPage {
  page: number;
  totalPages: number;
  results: Summary[];
}

async function list(path: string, fallback: MediaType | undefined, params: Params = {}): Promise<ListPage> {
  const j = await get(path, params);
  return {
    page: j.page,
    totalPages: j.total_pages,
    results: (j.results as Raw[]).map((r) => mapSummary(r, fallback)).filter((s): s is Summary => s !== null),
  };
}

export const searchTitles = (query: string, page = 1) =>
  list('/search/multi', undefined, { query, page, include_adult: false });

export const upcomingMovies = (page = 1) => list('/movie/upcoming', 'movie', { region: getState().settings.region, page });
export const nowPlaying = (page = 1) => list('/movie/now_playing', 'movie', { region: getState().settings.region, page });
export const seriesOnAir = (page = 1) => list('/tv/on_the_air', 'tv', { page });
export const trendingWeek = (page = 1) => list('/trending/all/week', undefined, { page });

export async function discoverMovies(params: Record<string, string | number>): Promise<DiscoverPage> {
  const j = await get('/discover/movie', params);
  return {
    page: j.page,
    totalPages: j.total_pages,
    totalResults: j.total_results,
    results: (j.results as Raw[]).map((r) => mapSummary(r, 'movie')).filter((s): s is Summary => s !== null),
  };
}

const detailCache = new Map<string, { at: number; value: Detail }>();

export async function getDetail(type: MediaType, id: number): Promise<Detail> {
  const region = getState().settings.region;
  const key = `${type}-${id}-${region}`;
  const hit = detailCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.value;
  const append = type === 'movie' ? 'watch/providers,release_dates' : 'watch/providers';
  const raw = await get(`/${type}/${id}`, { append_to_response: append });
  const value = mapDetail(type, raw, region);
  detailCache.set(key, { at: Date.now(), value });
  return value;
}

export async function listProviders(): Promise<Provider[]> {
  const region = getState().settings.region;
  const j = await get('/watch/providers/movie', { watch_region: region });
  const rows = (j.results as Raw[]).slice();
  const rank = (r: Raw) => r.display_priorities?.[region] ?? r.display_priority ?? 999;
  rows.sort((a, b) => rank(a) - rank(b));
  return rows.slice(0, 40).map((r) => ({ id: r.provider_id, name: r.provider_name, logoPath: r.logo_path ?? null }));
}

export async function testConnection(): Promise<void> {
  await get('/configuration');
}
