export type MediaType = 'movie' | 'tv';
export type Status = 'watchlist' | 'watching' | 'watched';
/** Animation is TMDB genre 16. "live" means everything that is not animation. */
export type StyleFilter = 'any' | 'live' | 'animation';

export interface CustomReminder {
  id: string;
  /** Local date and time, "YYYY-MM-DDTHH:mm" (the value of a datetime-local input). */
  at: string;
  label?: string;
  fired: boolean;
}

export interface NextEpisode {
  date: string;
  season: number;
  episode: number;
  name?: string;
}

export interface SeasonInfo {
  n: number;
  eps: number;
}

/** One tracked movie or series. This whole object is what gets synced. */
export interface Item {
  id: string;
  tmdbId?: number;
  type: MediaType;
  title: string;
  year?: number;
  posterPath?: string | null;
  /** Small JPEG data URL for titles you added yourself. */
  customPoster?: string;
  overview?: string;
  /** Movie release date, or the first air date of a series. YYYY-MM-DD. */
  releaseDate?: string;
  nextEpisode?: NextEpisode | null;
  tvStatus?: string;
  runtime?: number;
  genres?: string[];
  seasons?: SeasonInfo[];
  status: Status;
  /** Notify me on release day / when new episodes air. */
  remind: boolean;
  customReminders: CustomReminder[];
  /** 1 to 5 stars. */
  rating?: number;
  notes?: string;
  progress?: { season: number; episode: number };
  addedAt: number;
  updatedAt: number;
  /** Set when removed. Kept as a tombstone so deletes sync to other devices. */
  deletedAt?: number | null;
}

export type NewItem = Pick<Item, 'id' | 'type' | 'title'> &
  Partial<Omit<Item, 'id' | 'type' | 'title' | 'addedAt' | 'updatedAt' | 'deletedAt'>>;

/** A search / list result from TMDB. */
export interface Summary {
  type: MediaType;
  id: number;
  title: string;
  date?: string;
  posterPath: string | null;
  overview: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds?: number[];
}

export interface Provider {
  id: number;
  name: string;
  logoPath: string | null;
}

export interface Detail extends Summary {
  tagline?: string;
  runtime?: number;
  genres: string[];
  tvStatus?: string;
  nextEpisode?: NextEpisode | null;
  seasons?: SeasonInfo[];
  providers: { flatrate: Provider[]; rent: Provider[]; buy: Provider[]; link?: string };
}

export interface DiceFilters {
  yearFrom: number;
  yearTo: number;
  /** Minimum TMDB vote count. Higher means better known movies. */
  minVotes: number;
  genre: number | null;
  style: StyleFilter;
  maxRuntime: number | null;
  /** ISO 639-1 original language, or "" for any. */
  language: string;
  onlyMyServices: boolean;
  skipWatched: boolean;
}

export interface Settings {
  tmdbToken: string;
  region: string;
  language: string;
  /** "HH:mm" local time for release-day reminders. */
  remindTime: string;
  remindDaysBefore: number;
  theme: 'system' | 'light' | 'dark';
  closeToTray: boolean;
  supabaseUrl: string;
  supabaseKey: string;
  /** TMDB watch provider ids the user subscribes to. */
  providers: number[];
  dice: DiceFilters;
}

export interface AppState {
  items: Record<string, Item>;
  settings: Settings;
  /** Item ids with local changes that still need pushing to the cloud. */
  dirty: Record<string, true>;
  /** Reminder keys already shown on this device. */
  fired: Record<string, number>;
  recentRolls: number[];
}

export const makeId = (type: MediaType, tmdbId: number) => `${type}-${tmdbId}`;

export const yearOf = (date?: string): number | undefined => {
  if (!date) return undefined;
  const y = Number(date.slice(0, 4));
  return Number.isFinite(y) && y > 0 ? y : undefined;
};
