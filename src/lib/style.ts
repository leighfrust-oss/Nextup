import type { Item, StyleFilter, Summary } from './types';

/** TMDB's genre id for Animation. Everything else counts as live action. */
export const ANIMATION_GENRE = 16;

export const STYLE_OPTIONS: { value: StyleFilter; label: string }[] = [
  { value: 'any', label: 'All' },
  { value: 'live', label: 'Live action' },
  { value: 'animation', label: 'Animation' },
];

export const matchesStyle = (isAnimation: boolean, style: StyleFilter): boolean =>
  style === 'any' || (style === 'animation') === isAnimation;

export const itemIsAnimation = (i: Item): boolean => !!i.genres?.includes('Animation');
export const summaryIsAnimation = (s: Summary): boolean => !!s.genreIds?.includes(ANIMATION_GENRE);

export const styleLabel = (style: StyleFilter): string =>
  STYLE_OPTIONS.find((o) => o.value === style)?.label ?? '';
