import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '../components/common';
import { Poster } from '../components/Poster';
import { openItem } from '../lib/ui';
import { useItems } from '../lib/store';
import { fmtLong, fmtMonthYear, monthGrid, todayStr } from '../lib/dates';
import { buildEvents, type CalEvent } from '../lib/events';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView() {
  const items = useItems();
  const today = todayStr();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selected, setSelected] = useState<string>(today);

  const events = useMemo(() => buildEvents(items, today), [items, today]);
  const byDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);
  const cells = useMemo(() => monthGrid(year, month), [year, month]);

  const shift = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };
  const goToday = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelected(today);
  };

  const dayEvents = byDate.get(selected) ?? [];

  return (
    <div>
      <PageHeader title="Calendar">
        <button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft size={18} />
        </button>
        <strong className="month-label">{fmtMonthYear(year, month)}</strong>
        <button className="icon-btn" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight size={18} />
        </button>
        <button className="btn" onClick={goToday}>
          Today
        </button>
      </PageHeader>

      <div className="cal-layout">
        <div className="cal" role="grid" aria-label={fmtMonthYear(year, month)}>
          {DOW.map((d) => (
            <div key={d} className="cal-dow" role="columnheader">
              {d}
            </div>
          ))}
          {cells.map((c) => {
            const evs = byDate.get(c.date) ?? [];
            const day = Number(c.date.slice(8));
            return (
              <button
                key={c.date}
                role="gridcell"
                className={`cal-cell${c.inMonth ? '' : ' out'}${c.date === today ? ' today' : ''}${c.date === selected ? ' sel' : ''}`}
                onClick={() => setSelected(c.date)}
                aria-label={`${fmtLong(c.date)}, ${evs.length} event${evs.length === 1 ? '' : 's'}`}
              >
                <span className="cal-num">{day}</span>
                <span className="cal-events">
                  {evs.slice(0, 2).map((e, i) => (
                    <span key={i} className={`cal-chip ${e.kind}`}>
                      {e.item.title}
                    </span>
                  ))}
                  {evs.length > 2 && <span className="cal-more">+{evs.length - 2} more</span>}
                </span>
              </button>
            );
          })}
        </div>

        <aside className="cal-side">
          <h3>{fmtLong(selected)}</h3>
          {dayEvents.length === 0 ? (
            <p className="muted">Nothing on this day.</p>
          ) : (
            <ul className="rows compact">
              {dayEvents.map((e, i) => (
                <li key={i}>
                  <button className="row" onClick={() => openItem(e.item.id)}>
                    <div className="row-poster small">
                      <Poster title={e.item.title} path={e.item.posterPath} custom={e.item.customPoster} size="w92" />
                    </div>
                    <div className="row-main">
                      <div className="row-title">{e.item.title}</div>
                      <div className="row-sub">{e.label}</div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
