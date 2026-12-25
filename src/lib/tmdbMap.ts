import type { Detail, Item, MediaType, NextEpisode, Provider, SeasonInfo, Summary } from './types';
import { yearOf } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

export const IMG_BASE = 'https://image.tmdb.org/t/p';

export function posterUrl(path: string, size: 'w92' | 'w185' | 'w342' | 'w500' = 'w342'): string {
  return `${IMG_BASE}/${size}${path}`;
}

export function logoUrl(path: string): string {
  return `${IMG_BASE}/w92${path}`;
}

export function mapSummary(raw: Raw, fallbackType?: MediaType): Summary | null {
  const type = (raw.media_type ?? fallbackType) as string | undefined;
  if (type !== 'movie' && type !== 'tv') return null;
  const title = (type === 'movie' ? raw.title : raw.name) as string | undefined;
  if (!title || typeof raw.id !== 'number') return null;
  const date = ((type === 'movie' ? raw.release_date : raw.first_air_date) as string | undefined) || undefined;
  return {
    type,
    id: raw.id,
    title,
    date,
    posterPath: raw.poster_path ?? null,
    overview: raw.overview ?? '',
    voteAverage: Number(raw.vote_average) || 0,
    voteCount: Number(raw.vote_count) || 0,
    popularity: Number(raw.popularity) || 0,
    genreIds: Array.isArray(raw.genre_ids) ? raw.genre_ids : undefined,
  };
}

/** The earliest theatrical (type 3) or limited (type 2) release in the user's region, if any. */
export function regionReleaseDate(raw: Raw, region: string): string | undefined {
  const entry = (raw.release_dates?.results as Raw[] | undefined)?.find((r) => r.iso_3166_1 === region);
  const dates = ((entry?.release_dates as Raw[] | undefined) ?? [])
    .filter((d) => d.type === 2 || d.type === 3)
    .map((d) => String(d.release_date).slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return dates[0];
}

function mapProviders(list: Raw[] | undefined): Provider[] {
  return (list ?? []).map((p) => ({
    id: p.provider_id,
    name: p.provider_name,
    logoPath: p.logo_path ?? null,
  }));
}

export function mapDetail(type: MediaType, raw: Raw, region: string): Detail {
  const base = mapSummary(raw, type);
  if (!base) throw new Error('Unexpected response from TMDB.');
  const prov = (raw['watch/providers']?.results as Raw | undefined)?.[region];

  let nextEpisode: NextEpisode | null = null;
  let seasons: SeasonInfo[] | undefined;
  let runtime: number | undefined;
  let date = base.date;

  if (type === 'movie') {
    runtime = raw.runtime || undefined;
    date = regionReleaseDate(raw, region) ?? base.date;
  } else {
    const ne = raw.next_episode_to_air as Raw | null | undefined;
    if (ne?.air_date) {
      nextEpisode = {
        date: String(ne.air_date).slice(0, 10),
        season: ne.season_number,
        episode: ne.episode_number,
        name: ne.name || undefined,
      };
    }
    seasons = (raw.seasons as Raw[] | undefined)
      ?.filter((s) => s.season_number > 0 && s.episode_count > 0)
      .map((s) => ({ n: s.season_number, eps: s.episode_count }));
    runtime = (raw.episode_run_time as number[] | undefined)?.[0] || raw.last_episode_to_air?.runtime || undefined;
  }

  return {
    ...base,
    date,
    tagline: raw.tagline || undefined,
    runtime,
    genres: ((raw.genres as Raw[] | undefined) ?? []).map((g) => g.name as string),
    tvStatus: type === 'tv' ? raw.status : undefined,
    nextEpisode,
    seasons,
    providers: {
      flatrate: mapProviders(prov?.flatrate),
      rent: mapProviders(prov?.rent),
      buy: mapProviders(prov?.buy),
      link: prov?.link,
    },
  };
}

/** The fields of a library item that come from TMDB (everything else is the user's own). */
export function detailToFields(d: Detail): Partial<Item> {
  return {
    title: d.title,
    year: yearOf(d.date),
    posterPath: d.posterPath,
    overview: d.overview,
    releaseDate: d.date,
    nextEpisode: d.nextEpisode ?? null,
    tvStatus: d.tvStatus,
    runtime: d.runtime,
    genres: d.genres,
    seasons: d.seasons,
  };
}
