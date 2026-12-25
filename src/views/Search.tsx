import { useEffect, useState } from 'react';
import { Plus, Search as SearchIcon } from 'lucide-react';
import { PageHeader, Empty, StyleToggle } from '../components/common';
import { matchesStyle, summaryIsAnimation } from '../lib/style';
import { PosterCard } from '../components/Poster';
import type { Summary } from '../lib/types';
import { makeId, yearOf } from '../lib/types';
import { go, openCustom, openSummary, ui } from '../lib/ui';
import { useItems, useSettings } from '../lib/store';
import { searchTitles, TmdbError } from '../lib/tmdb';
import { addFromSummary } from '../lib/actions';

export function Search() {
  const { searchQuery: query, style } = ui.use();
  const settings = useSettings();
  const items = useItems();
  const [results, setResults] = useState<Summary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<TmdbError | Error | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    const q = query.trim();
    setPage(1);
    if (q.length < 2) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = window.setTimeout(() => {
      searchTitles(q, 1)
        .then((r) => {
          setResults(r.results);
          setTotalPages(r.totalPages);
          setError(null);
        })
        .catch((e) => setError(e))
        .finally(() => setLoading(false));
    }, 350);
    return () => window.clearTimeout(t);
  }, [query, settings.tmdbToken, settings.language]);

  const more = async () => {
    setLoading(true);
    try {
      const r = await searchTitles(query.trim(), page + 1);
      setResults((cur) => [...cur, ...r.results.filter((n) => !cur.some((c) => c.id === n.id && c.type === n.type))]);
      setPage(page + 1);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  };

  const tracked = new Set(items.map((i) => i.id));
  const shown = results.filter((r) => matchesStyle(summaryIsAnimation(r), style));

  return (
    <div>
      <PageHeader title="Search" />
      <div className="searchbar">
        <SearchIcon size={18} aria-hidden="true" />
        <input
          autoFocus
          type="search"
          placeholder="Search movies and series"
          value={query}
          onChange={(e) => ui.set((s) => ({ ...s, searchQuery: e.target.value }))}
          aria-label="Search movies and series"
        />
      </div>

      <div className="toolbar">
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

      {!error && query.trim().length < 2 && (
        <Empty title="Find something to track">
          <p>Type at least two letters. Can't find it? Add it yourself.</p>
          <button className="btn" onClick={openCustom}>
            Add custom title
          </button>
        </Empty>
      )}

      {!error && query.trim().length >= 2 && !loading && results.length === 0 && (
        <Empty title={`No results for "${query.trim()}"`}>
          <button className="btn" onClick={openCustom}>
            Add it as a custom title
          </button>
        </Empty>
      )}

      {results.length > 0 && shown.length === 0 && (
        <p className="muted center">
          None of these results are {style === 'animation' ? 'animation' : 'live action'}. Try Show more, or switch Style to All.
        </p>
      )}

      {results.length > 0 && (
        <>
          <div className="grid">
            {shown.map((r) => (
              <PosterCard
                key={`${r.type}-${r.id}`}
                title={r.title}
                path={r.posterPath}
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
          {page < totalPages && (
            <div className="center-row">
              <button className="btn" disabled={loading} onClick={more}>
                {loading ? 'Loading…' : 'Show more'}
              </button>
            </div>
          )}
        </>
      )}
      {loading && results.length === 0 && <p className="muted center">Searching…</p>}
    </div>
  );
}
