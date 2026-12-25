/** All dates are plain local "YYYY-MM-DD" strings so time zones never shift a release day. */

export const pad = (n: number) => String(n).padStart(2, '0');

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr(now: Date = new Date()): string {
  return ymd(now);
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Whole days from a to b (b minus a), ignoring daylight saving. */
export function diffDays(a: string, b: string): number {
  const [ya, ma, da] = a.slice(0, 10).split('-').map(Number);
  const [yb, mb, db] = b.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

export function daysUntil(date: string, now: Date = new Date()): number {
  return diffDays(todayStr(now), date);
}

export function addDays(date: string, n: number): string {
  const d = parseYmd(date);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

export function fmtShort(date: string, now: Date = new Date()): string {
  const d = parseYmd(date);
  const sameYear = d.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(d);
}

export function fmtLong(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parseYmd(date));
}

export function fmtWeekday(date: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(parseYmd(date));
}

export function fmtMonthYear(year: number, month: number): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  );
}

export function fmtTime(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' }).format(d);
}

export type BadgeTone = 'today' | 'soon' | 'later' | 'past';

export function dateBadge(date: string, now: Date = new Date()): { label: string; tone: BadgeTone } {
  const n = daysUntil(date, now);
  if (n < 0) return { label: fmtShort(date, now), tone: 'past' };
  if (n === 0) return { label: 'Today', tone: 'today' };
  if (n === 1) return { label: 'Tomorrow', tone: 'soon' };
  if (n <= 6) return { label: fmtWeekday(date), tone: 'soon' };
  return { label: fmtShort(date, now), tone: 'later' };
}

export interface DayCell {
  date: string;
  inMonth: boolean;
}

/** Six weeks of cells for a month view, weeks starting on Sunday. month is 0 to 11. */
export function monthGrid(year: number, month: number): DayCell[] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const cells: DayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({ date: ymd(d), inMonth: d.getMonth() === month });
  }
  return cells;
}

/** "YYYY-MM-DDTHH:mm" for the given date, suitable for a datetime-local input. */
export function toLocalInput(d: Date): string {
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
