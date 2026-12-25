import { useMemo, useSyncExternalStore } from 'react';
import type { AppState, Item, NewItem, Settings } from './types';
import { mergeItems } from './merge';

const KEY = 'nextup.v1';
const TOMBSTONE_TTL = 60 * 86_400_000;
const FIRED_TTL = 120 * 86_400_000;

export const DEFAULT_SETTINGS: Settings = {
  tmdbToken: import.meta.env?.VITE_TMDB_TOKEN ?? '',
  region: 'PH',
  language: 'en-US',
  remindTime: '09:00',
  remindDaysBefore: 0,
  theme: 'system',
  closeToTray: false,
  supabaseUrl: import.meta.env?.VITE_SUPABASE_URL ?? '',
  supabaseKey: import.meta.env?.VITE_SUPABASE_ANON_KEY ?? '',
  providers: [],
  dice: {
    yearFrom: 2000,
    yearTo: 2026,
    minVotes: 300,
    genre: null,
    style: 'any',
    maxRuntime: null,
    language: '',
    onlyMyServices: false,
    skipWatched: true,
  },
};

function load(): AppState {
  const empty: AppState = {
    items: {},
    settings: DEFAULT_SETTINGS,
    dirty: {},
    fired: {},
    recentRolls: [],
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const p = JSON.parse(raw) as Partial<AppState>;
    const now = Date.now();
    const dirty = p.dirty ?? {};
    const items: Record<string, Item> = {};
    for (const [id, item] of Object.entries(p.items ?? {})) {
      // Drop old tombstones, but never one that has not been pushed yet.
      if (item.deletedAt && now - item.deletedAt > TOMBSTONE_TTL && !dirty[id]) continue;
      items[id] = item;
    }
    const fired: Record<string, number> = {};
    for (const [k, t] of Object.entries(p.fired ?? {})) if (now - t < FIRED_TTL) fired[k] = t;
    return {
      items,
      settings: {
        ...DEFAULT_SETTINGS,
        ...p.settings,
        dice: { ...DEFAULT_SETTINGS.dice, ...p.settings?.dice },
      },
      dirty,
      fired,
      recentRolls: p.recentRolls ?? [],
    };
  } catch {
    return empty;
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();

function commit(next: AppState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Could not save to local storage', e);
  }
  listeners.forEach((fn) => fn());
}

export const getState = () => state;

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ---- hooks -------------------------------------------------------------

export const useItemsMap = () => useSyncExternalStore(subscribe, () => state.items);

export function useItems(): Item[] {
  const map = useItemsMap();
  return useMemo(() => Object.values(map).filter((i) => !i.deletedAt), [map]);
}

export function useItem(id?: string): Item | undefined {
  const map = useItemsMap();
  const item = id ? map[id] : undefined;
  return item && !item.deletedAt ? item : undefined;
}

export const useSettings = (): Settings => useSyncExternalStore(subscribe, () => state.settings);

// ---- item actions ------------------------------------------------------

export function upsertNew(input: NewItem): Item {
  const existing = state.items[input.id];
  if (existing && !existing.deletedAt) return existing;
  const now = Date.now();
  const item: Item = {
    status: 'watchlist',
    remind: true,
    customReminders: [],
    ...input,
    addedAt: now,
    updatedAt: Math.max(now, (existing?.updatedAt ?? 0) + 1),
    deletedAt: null,
  };
  commit({ ...state, items: { ...state.items, [item.id]: item }, dirty: { ...state.dirty, [item.id]: true } });
  return item;
}

export function updateItem(id: string, patch: Partial<Item>): void {
  const cur = state.items[id];
  if (!cur) return;
  const next: Item = { ...cur, ...patch, id, updatedAt: Math.max(Date.now(), cur.updatedAt + 1) };
  commit({ ...state, items: { ...state.items, [id]: next }, dirty: { ...state.dirty, [id]: true } });
}

/** Update fields that come from TMDB. Not a user edit, so it does not sync or bump the timestamp. */
export function patchMeta(id: string, patch: Partial<Item>): void {
  const cur = state.items[id];
  if (!cur || cur.deletedAt) return;
  const next = { ...cur, ...patch, id };
  if (JSON.stringify(next) === JSON.stringify(cur)) return;
  commit({ ...state, items: { ...state.items, [id]: next } });
}

export function removeItem(id: string): void {
  const cur = state.items[id];
  if (!cur || cur.deletedAt) return;
  const now = Math.max(Date.now(), cur.updatedAt + 1);
  commit({
    ...state,
    items: { ...state.items, [id]: { ...cur, deletedAt: now, updatedAt: now } },
    dirty: { ...state.dirty, [id]: true },
  });
}

export function restoreItem(id: string): void {
  const cur = state.items[id];
  if (!cur || !cur.deletedAt) return;
  const now = Math.max(Date.now(), cur.updatedAt + 1);
  commit({
    ...state,
    items: { ...state.items, [id]: { ...cur, deletedAt: null, updatedAt: now } },
    dirty: { ...state.dirty, [id]: true },
  });
}

// ---- settings and misc state ------------------------------------------

export function setSettings(patch: Partial<Settings>): void {
  commit({ ...state, settings: { ...state.settings, ...patch } });
}

export function markFired(key: string): void {
  commit({ ...state, fired: { ...state.fired, [key]: Date.now() } });
}

export function rememberRoll(movieId: number): void {
  commit({ ...state, recentRolls: [movieId, ...state.recentRolls.filter((x) => x !== movieId)].slice(0, 40) });
}

// ---- sync support ------------------------------------------------------

/** Merge items from the cloud (or an import). Returns how many local items changed. */
export function applyRemote(incoming: Item[], full: boolean): { changed: number; queued: number } {
  const res = mergeItems(state.items, incoming, full);
  if (res.changed.length === 0 && res.toPush.length === 0) return { changed: 0, queued: 0 };
  const dirty = { ...state.dirty };
  for (const id of res.changed) delete dirty[id];
  for (const id of res.toPush) dirty[id] = true;
  commit({ ...state, items: res.items, dirty });
  return { changed: res.changed.length, queued: res.toPush.length };
}

/** Clear the dirty flag only for items that were not edited again while pushing. */
export function clearDirty(pushed: { id: string; updatedAt: number }[]): void {
  const dirty = { ...state.dirty };
  let touched = false;
  for (const p of pushed) {
    if (state.items[p.id]?.updatedAt === p.updatedAt && dirty[p.id]) {
      delete dirty[p.id];
      touched = true;
    }
  }
  if (touched) commit({ ...state, dirty });
}

/** Import items from a backup: newer copies win, and anything that changed is queued for sync. */
export function importItems(items: Item[]): number {
  const before = state.items;
  const res = mergeItems(before, items, false);
  if (res.changed.length === 0) return 0;
  const dirty = { ...state.dirty };
  for (const id of res.changed) dirty[id] = true;
  commit({ ...state, items: res.items, dirty });
  return res.changed.length;
}
