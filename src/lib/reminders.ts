import { getState, markFired, updateItem } from './store';
import { computeDue } from './remindLogic';
import { notify } from './platform';

let started = false;

function tick(): void {
  const st = getState();
  const items = Object.values(st.items).filter((i) => !i.deletedAt);
  const due = computeDue(items, st.settings, st.fired, new Date());
  for (const d of due) {
    if (!d.silent) notify(d.title, d.body, d.itemId);
    markFired(d.key);
    if (d.kind === 'custom' && d.customId) {
      const item = getState().items[d.itemId];
      if (item) {
        updateItem(d.itemId, {
          customReminders: item.customReminders.map((r) => (r.id === d.customId ? { ...r, fired: true } : r)),
        });
      }
    }
  }
}

/** Checks twice a minute for reminders that are due. Runs while the app (or its tray icon) is open. */
export function startReminders(): void {
  if (started) return;
  started = true;
  tick();
  window.setInterval(tick, 30_000);
}
