import { createClient, type RealtimeChannel, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { createStore } from './mini';
import { applyRemote, clearDirty, getState, subscribe as subscribeStore } from './store';
import type { Item } from './types';

export interface SyncState {
  phase: 'off' | 'signed-out' | 'idle' | 'syncing' | 'error';
  email: string | null;
  lastSync: number | null;
  error: string | null;
}

export const syncStore = createStore<SyncState>({ phase: 'off', email: null, lastSync: null, error: null });

let client: SupabaseClient | null = null;
let clientKey = '';
let authSub: { unsubscribe: () => void } | null = null;
let channel: RealtimeChannel | null = null;
let started = false;
let busy = false;
let again = false;

function describe(e: unknown): string {
  const msg = e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e));
  if (/nextup_items/.test(msg) && /(find|exist|relation)/i.test(msg)) {
    return 'The nextup_items table is missing. Run supabase/schema.sql in the Supabase SQL editor.';
  }
  if (/fetch|network/i.test(msg)) return 'Could not reach Supabase. Check your connection and the project URL.';
  return msg;
}

function getClient(): SupabaseClient | null {
  const url = getState().settings.supabaseUrl.trim();
  const key = getState().settings.supabaseKey.trim();
  if (!url || !key) {
    authSub?.unsubscribe();
    authSub = null;
    client = null;
    clientKey = '';
    return null;
  }
  const k = `${url}|${key}`;
  if (client && k === clientKey) return client;

  authSub?.unsubscribe();
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'nextup.auth' },
  });
  clientKey = k;
  const sub = client.auth.onAuthStateChange((_event, session) => {
    // Supabase advises against awaiting its own calls inside this callback.
    setTimeout(() => void handleSession(session), 0);
  });
  authSub = sub.data.subscription;
  return client;
}

async function handleSession(session: Session | null): Promise<void> {
  if (!session) {
    stopRealtime();
    syncStore.set((s) => ({ ...s, phase: client ? 'signed-out' : 'off', email: null, error: null }));
    return;
  }
  syncStore.set((s) => ({ ...s, phase: 'idle', email: session.user.email ?? null, error: null }));
  startRealtime(session.user.id);
  await syncNow();
}

function startRealtime(uid: string): void {
  stopRealtime();
  if (!client) return;
  channel = client
    .channel(`nextup-${uid}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'nextup_items', filter: `user_id=eq.${uid}` },
      (payload) => {
        const row = payload.new as { data?: Item } | undefined;
        if (row?.data) applyRemote([row.data], false);
      },
    )
    .subscribe();
}

function stopRealtime(): void {
  if (channel && client) void client.removeChannel(channel);
  channel = null;
}

/** Call after the Supabase URL or key changes in Settings. */
export function reconfigureSync(): void {
  stopRealtime();
  const c = getClient();
  if (!c) {
    syncStore.set((s) => ({ ...s, phase: 'off', email: null, error: null }));
    return;
  }
  syncStore.set((s) => ({ ...s, phase: s.email ? s.phase : 'signed-out', error: null }));
}

export async function syncNow(): Promise<void> {
  const c = getClient();
  if (!c) return;
  const phase = syncStore.get().phase;
  if (phase === 'off' || phase === 'signed-out') return;
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  syncStore.set((s) => ({ ...s, phase: 'syncing', error: null }));
  try {
    const {
      data: { session },
    } = await c.auth.getSession();
    if (!session) {
      syncStore.set((s) => ({ ...s, phase: 'signed-out', email: null }));
      return;
    }
    const uid = session.user.id;

    // Pull everything, in pages of 1000.
    const remote: Item[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c
        .from('nextup_items')
        .select('data')
        .eq('user_id', uid)
        .order('id')
        .range(from, from + 999);
      if (error) throw error;
      for (const row of data ?? []) remote.push(row.data as Item);
      if (!data || data.length < 1000) break;
    }
    applyRemote(remote, true);

    // Push whatever is still marked as changed locally.
    const st = getState();
    const ids = Object.keys(st.dirty).filter((id) => st.items[id]);
    for (let i = 0; i < ids.length; i += 200) {
      const rows = ids.slice(i, i + 200).map((id) => {
        const item = st.items[id];
        return { user_id: uid, id, data: item, updated_at: item.updatedAt, deleted_at: item.deletedAt ?? null };
      });
      const { error } = await c.from('nextup_items').upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw error;
      clearDirty(rows.map((r) => ({ id: r.id, updatedAt: r.updated_at })));
    }
    syncStore.set((s) => ({ ...s, phase: 'idle', lastSync: Date.now(), error: null }));
  } catch (e) {
    syncStore.set((s) => ({ ...s, phase: 'error', error: describe(e) }));
  } finally {
    busy = false;
    if (again) {
      again = false;
      setTimeout(() => void syncNow(), 500);
    }
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  const c = getClient();
  if (!c) throw new Error('Add your Supabase URL and anon key first.');
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email: string, password: string): Promise<string> {
  const c = getClient();
  if (!c) throw new Error('Add your Supabase URL and anon key first.');
  const { data, error } = await c.auth.signUp({ email, password });
  if (error) throw error;
  return data.session
    ? 'Account created and signed in.'
    : 'Account created. Check your email to confirm it, then sign in.';
}

export async function signOut(): Promise<void> {
  const c = getClient();
  if (c) await c.auth.signOut();
}

/** Starts background syncing: on sign-in, after local edits, on window focus and every 5 minutes. */
export function startSync(): void {
  if (started) return;
  started = true;
  getClient();
  if (!client) syncStore.set((s) => ({ ...s, phase: 'off' }));

  window.addEventListener('focus', () => void syncNow());
  window.setInterval(() => void syncNow(), 5 * 60_000);

  let timer: number | undefined;
  subscribeStore(() => {
    if (!client || Object.keys(getState().dirty).length === 0) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void syncNow(), 2000);
  });
}

export const useSync = syncStore.use;
