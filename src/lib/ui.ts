import { createStore } from './mini';
import type { MediaType, Status, StyleFilter } from './types';
import { makeId } from './types';
import type { Summary } from './types';
import { getState } from './store';

export type View = 'home' | 'upcoming' | 'library' | 'calendar' | 'discover' | 'search' | 'settings';

export type ModalState =
  | null
  | { kind: 'title'; itemId?: string; tmdb?: { type: MediaType; id: number } }
  | { kind: 'dice'; autoRoll?: boolean }
  | { kind: 'custom' };

interface UiState {
  view: View;
  modal: ModalState;
  libraryTab: Status;
  searchQuery: string;
  /** Live action / Animation filter shared by Library, Discover and Search. */
  style: StyleFilter;
}

export const ui = createStore<UiState>({
  view: 'home',
  modal: null,
  libraryTab: 'watchlist',
  searchQuery: '',
  style: 'any',
});

export const go = (view: View) => ui.set((s) => ({ ...s, view, modal: null }));
export const closeModal = () => ui.set((s) => ({ ...s, modal: null }));
export const openDice = (opts: { autoRoll?: boolean } = {}) =>
  ui.set((s) => ({ ...s, modal: { kind: 'dice', ...opts } }));
export const openCustom = () => ui.set((s) => ({ ...s, modal: { kind: 'custom' } }));
export const openItem = (itemId: string) => ui.set((s) => ({ ...s, modal: { kind: 'title', itemId } }));

/** Open a TMDB result: the saved item if it is in the library, otherwise a preview. */
export function openSummary(s: Pick<Summary, 'type' | 'id'>) {
  const id = makeId(s.type, s.id);
  const existing = getState().items[id];
  if (existing && !existing.deletedAt) openItem(id);
  else ui.set((st) => ({ ...st, modal: { kind: 'title', tmdb: { type: s.type, id: s.id } } }));
}
