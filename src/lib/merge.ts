import type { Item } from './types';

export interface MergeResult {
  items: Record<string, Item>;
  /** Ids where the incoming copy won and replaced the local one. */
  changed: string[];
  /** Ids where the local copy is newer (or missing remotely) and should be pushed. */
  toPush: string[];
}

/**
 * Last write wins, per item. Removed items stay as tombstones (deletedAt set) so a
 * delete on one device beats an older copy on another.
 *
 * Pass full = true when `incoming` is the complete remote set, so local-only items
 * get queued for upload. For single realtime rows pass full = false.
 */
export function mergeItems(local: Record<string, Item>, incoming: Item[], full: boolean): MergeResult {
  const items = { ...local };
  const changed: string[] = [];
  const toPush: string[] = [];
  const seen = new Set<string>();

  for (const remote of incoming) {
    if (!remote || typeof remote.id !== 'string') continue;
    seen.add(remote.id);
    const mine = items[remote.id];
    if (!mine) {
      items[remote.id] = remote;
      changed.push(remote.id);
    } else if (remote.updatedAt > mine.updatedAt) {
      items[remote.id] = remote;
      changed.push(remote.id);
    } else if (remote.updatedAt < mine.updatedAt) {
      toPush.push(remote.id);
    }
  }

  if (full) {
    for (const id of Object.keys(local)) if (!seen.has(id)) toPush.push(id);
  }
  return { items, changed, toPush };
}
