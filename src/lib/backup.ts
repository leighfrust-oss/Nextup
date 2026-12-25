import type { Item, Settings, Status } from './types';

const STATUSES: Status[] = ['watchlist', 'watching', 'watched'];

export interface BackupFile {
  app: 'nextup';
  version: 1;
  exportedAt: string;
  items: Item[];
  /** Preferences only. Tokens and keys are never exported. */
  settings: Partial<Settings>;
}

export function buildBackup(items: Item[], settings: Settings): BackupFile {
  const { tmdbToken: _t, supabaseUrl: _u, supabaseKey: _k, ...safe } = settings;
  void _t;
  void _u;
  void _k;
  return {
    app: 'nextup',
    version: 1,
    exportedAt: new Date().toISOString(),
    items: items.filter((i) => !i.deletedAt),
    settings: safe,
  };
}

/** Validate and normalise a backup file. Throws a readable error for the wrong kind of file. */
export function parseBackup(text: string): Item[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const list = (json as { items?: unknown })?.items;
  if (!Array.isArray(list)) throw new Error('That does not look like a Nextup backup.');

  const now = Date.now();
  const out: Item[] = [];
  for (const raw of list as Partial<Item>[]) {
    if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string') continue;
    if (raw.type !== 'movie' && raw.type !== 'tv') continue;
    out.push({
      ...raw,
      id: raw.id,
      title: raw.title,
      type: raw.type,
      status: STATUSES.includes(raw.status as Status) ? (raw.status as Status) : 'watchlist',
      remind: raw.remind !== false,
      customReminders: Array.isArray(raw.customReminders) ? raw.customReminders : [],
      addedAt: typeof raw.addedAt === 'number' ? raw.addedAt : now,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
      deletedAt: null,
    });
  }
  return out;
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
