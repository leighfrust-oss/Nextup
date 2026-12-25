import { PageHeader, BellToggle, Empty, TypeIcon } from '../components/common';
import { Poster } from '../components/Poster';
import { go, openItem } from '../lib/ui';
import { useItems } from '../lib/store';
import { dateBadge, fmtLong, todayStr } from '../lib/dates';
import { groupUpcoming } from '../lib/events';

export function Upcoming() {
  const items = useItems();
  const groups = groupUpcoming(items, todayStr());

  return (
    <div>
      <PageHeader title="Upcoming" />
      {groups.length === 0 ? (
        <Empty title="Nothing coming up">
          <p>Titles with a release date or a next episode show here. Browse what's new in Discover.</p>
          <button className="btn primary" onClick={() => go('discover')}>
            Open Discover
          </button>
        </Empty>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="group">
            <h2 className="group-title">{g.title}</h2>
            <ul className="rows">
              {g.entries.map((e) => {
                const badge = dateBadge(e.date);
                return (
                  <li key={e.item.id}>
                    <button className="row" onClick={() => openItem(e.item.id)}>
                      <div className="row-poster">
                        <Poster title={e.item.title} path={e.item.posterPath} custom={e.item.customPoster} size="w185" />
                      </div>
                      <div className="row-main">
                        <div className="row-title">{e.item.title}</div>
                        <div className="row-sub">
                          <TypeIcon type={e.item.type} size={13} /> {e.label} · {fmtLong(e.date)}
                        </div>
                      </div>
                      <span className={`badge-inline badge-${badge.tone}`}>{badge.label}</span>
                    </button>
                    <BellToggle item={e.item} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
