export const GENRES: { id: number; name: string }[] = [
  { id: 28, name: 'Action' },
  { id: 12, name: 'Adventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' },
  { id: 10751, name: 'Family' },
  { id: 14, name: 'Fantasy' },
  { id: 36, name: 'History' },
  { id: 27, name: 'Horror' },
  { id: 10402, name: 'Music' },
  { id: 9648, name: 'Mystery' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Science Fiction' },
  { id: 53, name: 'Thriller' },
  { id: 10752, name: 'War' },
  { id: 37, name: 'Western' },
];

export const genreName = (id: number) => GENRES.find((g) => g.id === id)?.name;

export const LANGUAGES: { code: string; name: string }[] = [
  { code: '', name: 'Any language' },
  { code: 'en', name: 'English' },
  { code: 'tl', name: 'Filipino' },
  { code: 'ko', name: 'Korean' },
  { code: 'ja', name: 'Japanese' },
  { code: 'hi', name: 'Hindi' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'zh', name: 'Chinese' },
  { code: 'th', name: 'Thai' },
];

export const VOTE_PRESETS: { votes: number; name: string }[] = [
  { votes: 2000, name: 'Blockbusters' },
  { votes: 500, name: 'Popular' },
  { votes: 300, name: 'Well known' },
  { votes: 50, name: 'Include hidden gems' },
];

export const REGION_CODES = [
  'PH', 'US', 'GB', 'SG', 'AU', 'CA', 'IN', 'JP', 'KR', 'MY', 'ID', 'TH',
  'VN', 'HK', 'TW', 'NZ', 'DE', 'FR', 'ES', 'IT', 'BR', 'MX', 'AE', 'SA',
];

export function regionName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

export const REMIND_BEFORE_OPTIONS = [
  { days: 0, name: 'On the day' },
  { days: 1, name: '1 day before' },
  { days: 2, name: '2 days before' },
  { days: 3, name: '3 days before' },
  { days: 7, name: '1 week before' },
];
