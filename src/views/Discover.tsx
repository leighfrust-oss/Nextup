import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { PageHeader, Segmented, StyleToggle } from '../components/common';
import { matchesStyle, summaryIsAnimation } from '../lib/style';
import { PosterCard } from '../components/Poster';
import type { Summary } from '../lib/types';
import { makeId, yearOf } from '../lib/types';
import { go, openSummary, ui } from '../lib/ui';
import { useItems, useSettings } from '../lib/store';
import { nowPlaying, seriesOnAir, trendingWeek, upcomingMovies, TmdbError, type ListPage } from '../lib/tmdb';
import { addFromSummary } from '../lib/actions';
import { dateBadge, todayStr } from '../lib/dates';

type Tab = 'upcoming' | 'now' | 'tv' | 'trending';

const LOADERS: Record<Tab, (page: number) => Promise<ListPage>> = {
  upcoming: upcomingMovies,
  now: nowPlaying,
  tv: seriesOnAir,
  trending: trendingWeek,
};

export function Discover() {
  const [tab, setTab] = useState<Tab>('upcoming');
  const [results, setResults] = useState<Summary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const settings = useSettings();
  const items = useItems();
  const style = ui.use().style;
  const shown = results.filter((r) => matchesStyle(summaryIsAnimation(r), style));

  useEffect(() => {
    let live = true;
    setLoading(true);
    setResults([]);
    setError(null);
    setPage(1);
    LOADERS[tab](1)
      .then((r) => {
        if (!live) return;
        const today = todayStr();
        // The "upcoming" list can include titles that already came out.
        setResults(tab === 'upcoming' ? r.results.filter((m) => !m.date || m.date >= today) : r.results);
        setTotalPages(r.totalPages);
      })
      .catch((e) => live && setError(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [tab, settings.tmdbToken, settings.region, settings.language]);

  const more = async () => {
    setLoading(true);
    try {
      const r = await LOADERS[tab](page + 1);
      setResults((cur) => [...cur, ...r.results.filter((n) => !cur.some((c) => c.id === n.id && c.type === n.type))]);
      setPage(page + 1);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  };

  const tracked = new Set(items.map((i) => i.id));

  return (
    <div>
      <PageHeader title="Discover" />
      <div className="toolbar">
        <Segmented
          label="Discover"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'upcoming', label: 'Coming soon' },
            { value: 'now', label: 'In cinemas' },
            { value: 'tv', label: 'Series on air' },
            { value: 'trending', label: 'Trending' },
          ]}
        />
        <StyleToggle />
      </div>

      {error && (
        <div className="notice error">
          <p>{error.message}</p>
          {(error as TmdbError).code === 'NO_TOKEN' || (error as TmdbError).code === 'AUTH' ? (
            <button className="btn" onClick={() => go('settings')}>
              Open Settings
            </button>
          ) : null}
        </div>
      )}

      <div className="grid">
        {shown.map((r) => (
          <PosterCard
            key={`${r.type}-${r.id}`}
            title={r.title}
            path={r.posterPath}
            badge={r.date ? dateBadge(r.date) : undefined}
            sub={`${r.type === 'movie' ? 'Movie' : 'Series'}${yearOf(r.date) ? ` · ${yearOf(r.date)}` : ''}`}
            onClick={() => openSummary(r)}
          >
            {!tracked.has(makeId(r.type, r.id)) && (
              <button
                className="icon-btn"
                aria-label={`Add ${r.title} to watchlist`}
                title="Add to Watchlist"
                onClick={(e) => {
                  e.stopPropagation();
                  addFromSummary(r);
                }}
              >
                <Plus size={17} />
              </button>
            )}
          </PosterCard>
        ))}
      </div>
      {!loading && !error && results.length > 0 && shown.length === 0 && (
        <p className="muted center">
          Nothing on this page is {style === 'animation' ? 'animation' : 'live action'}. Try Show more, or switch Style to All.
        </p>
      )}
      {loading && <p className="muted center">Loading…</p>}
      {!loading && !error && results.length > 0 && page < totalPages && (
        <div className="center-row">
          <button className="btn" onClick={more}>
            Show more
          </button>
        </div>
      )}
    </div>
  );
}
