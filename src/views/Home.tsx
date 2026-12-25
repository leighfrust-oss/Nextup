import { Dices, Plus } from 'lucide-react';
import { PosterCard } from '../components/Poster';
import { BellToggle, Empty } from '../components/common';
import { go, openCustom, openDice, openItem } from '../lib/ui';
import { useItems, useSettings } from '../lib/store';
import { dateBadge, todayStr } from '../lib/dates';
import { groupUpcoming } from '../lib/events';
import { formatProgress } from '../lib/progress';
import { stepEpisode } from '../lib/actions';

export function Home() {
  const items = useItems();
  const settings = useSettings();
  const today = todayStr();

  const upcoming = groupUpcoming(items, today)
    .filter((g) => g.key !== 'recent')
    .flatMap((g) => g.entries)
    .slice(0, 12);
  const recent = groupUpcoming(items, today).find((g) => g.key === 'recent')?.entries.slice(0, 6) ?? [];
  const watching = items.filter((i) => i.status === 'watching').sort((a, b) => b.updatedAt - a.updatedAt);
  const watchlist = items.filter((i) => i.status === 'watchlist').sort((a, b) => b.addedAt - a.addedAt).slice(0, 12);

  if (items.length === 0) {
    return (
      <div className="home">
        <Empty title="Start your first list">
          <p>Search for a movie or series to track, or let the dice choose something for you.</p>
          <div className="btn-row center-row">
            <button className="btn primary" onClick={() => go('search')}>
              Find a title
            </button>
            <button className="btn" onClick={() => openDice()}>
              <Dices size={16} /> Roll the dice
            </button>
            <button className="btn ghost" onClick={openCustom}>
              Add custom title
            </button>
          </div>
          {!settings.tmdbToken && (
            <p className="tiny muted">
              First, add your free TMDB token in{' '}
              <button className="link" onClick={() => go('settings')}>
                Settings
              </button>
              .
            </p>
          )}
        </Empty>
      </div>
    );
  }

  return (
    <div className="home">
      <section className="dice-banner">
        <div>
          <h2>Can't decide what to watch?</h2>
          <p className="muted">Take a gamble. We'll pick a movie from {settings.dice.yearFrom} to {settings.dice.yearTo}.</p>
        </div>
        <div className="btn-row">
          <button className="btn primary big" onClick={() => openDice({ autoRoll: true })}>
            <Dices size={18} /> Roll the dice
          </button>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Coming up</h2>
          <button className="link" onClick={() => go('upcoming')}>
            See all
          </button>
        </div>
        {upcoming.length > 0 ? (
          <div className="grid">
            {upcoming.map((e) => (
              <PosterCard
                key={e.item.id}
                title={e.item.title}
                path={e.item.posterPath}
                custom={e.item.customPoster}
                badge={dateBadge(e.date)}
                sub={e.label}
                onClick={() => openItem(e.item.id)}
              >
                <BellToggle item={e.item} />
              </PosterCard>
            ))}
          </div>
        ) : (
          <p className="muted">
            Nothing dated yet. Add something that's coming soon from{' '}
            <button className="link" onClick={() => go('discover')}>
              Discover
            </button>
            .
          </p>
        )}
      </section>

      {recent.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Recently out</h2>
          </div>
          <div className="grid">
            {recent.map((e) => (
              <PosterCard
                key={e.item.id}
                title={e.item.title}
                path={e.item.posterPath}
                custom={e.item.customPoster}
                badge={dateBadge(e.date)}
                sub={e.label}
                onClick={() => openItem(e.item.id)}
              />
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>Watching</h2>
          <button className="link" onClick={() => go('library')}>
            Library
          </button>
        </div>
        <div className="grid">
          {watching.map((i) => (
            <PosterCard
              key={i.id}
              title={i.title}
              path={i.posterPath}
              custom={i.customPoster}
              sub={formatProgress(i)}
              onClick={() => openItem(i.id)}
            >
              {i.type === 'tv' && (
                <button
                  className="icon-btn"
                  aria-label="Mark next episode watched"
                  title="Watched next episode"
                  onClick={(e) => {
                    e.stopPropagation();
                    stepEpisode(i);
                  }}
                >
                  <Plus size={17} />
                </button>
              )}
            </PosterCard>
          ))}
          <div className="card">
            <button className="card-main add-tile" onClick={() => go('search')} aria-label="Add a title">
              <div className="card-art add-art">
                <Plus size={30} />
              </div>
              <div className="card-title muted">Add title</div>
            </button>
          </div>
        </div>
      </section>

      {watchlist.length > 0 && (
        <section>
          <div className="section-head">
            <h2>On your watchlist</h2>
            <button className="link" onClick={() => go('library')}>
              See all
            </button>
          </div>
          <div className="grid">
            {watchlist.map((i) => (
              <PosterCard
                key={i.id}
                title={i.title}
                path={i.posterPath}
                custom={i.customPoster}
                sub={i.year ? String(i.year) : undefined}
                onClick={() => openItem(i.id)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
