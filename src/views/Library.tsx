import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PageHeader, Empty, Segmented, StyleToggle } from '../components/common';
import { itemIsAnimation, matchesStyle } from '../lib/style';
import { PosterCard } from '../components/Poster';
import type { Item, Status } from '../lib/types';
import { go, openCustom, openItem, ui } from '../lib/ui';
import { updateItem, useItems } from '../lib/store';
import { STATUS_LABEL, removeWithUndo, stepEpisode } from '../lib/actions';
import { formatProgress } from '../lib/progress';

type Sort = 'recent' | 'title' | 'year' | 'rating';
type Kind = 'all' | 'movie' | 'tv';

function sortItems(list: Item[], sort: Sort): Item[] {
  const l = [...list];
  switch (sort) {
    case 'title':
      return l.sort((a, b) => a.title.localeCompare(b.title));
    case 'year':
      return l.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    case 'rating':
      return l.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title));
    default:
      return l.sort((a, b) => b.addedAt - a.addedAt);
  }
}

export function Library() {
  const items = useItems();
  const { libraryTab: tab, style } = ui.use();
  const [sort, setSort] = useState<Sort>('recent');
  const [kind, setKind] = useState<Kind>('all');
  const [filter, setFilter] = useState('');

  const counts = useMemo(
    () => ({
      watchlist: items.filter((i) => i.status === 'watchlist').length,
      watching: items.filter((i) => i.status === 'watching').length,
      watched: items.filter((i) => i.status === 'watched').length,
    }),
    [items],
  );

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return sortItems(
      items.filter(
        (i) =>
          i.status === tab &&
          (kind === 'all' || i.type === kind) &&
          matchesStyle(itemIsAnimation(i), style) &&
          (!q || i.title.toLowerCase().includes(q)),
      ),
      sort,
    );
  }, [items, tab, kind, style, sort, filter]);

  return (
    <div>
      <PageHeader title="Library">
        <button className="btn" onClick={openCustom}>
          <Plus size={16} /> Custom title
        </button>
        <button className="btn primary" onClick={() => go('search')}>
          <Plus size={16} /> Add
        </button>
      </PageHeader>

      <div className="toolbar">
        <Segmented
          label="List"
          value={tab}
          onChange={(v) => ui.set((s) => ({ ...s, libraryTab: v }))}
          options={(Object.keys(STATUS_LABEL) as Status[]).map((s) => ({ value: s, label: STATUS_LABEL[s], count: counts[s] }))}
        />
        <div className="toolbar-right">
          <StyleToggle />
          <input className="small" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by title" />
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} aria-label="Type">
            <option value="all">Movies and series</option>
            <option value="movie">Movies</option>
            <option value="tv">Series</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
            <option value="recent">Recently added</option>
            <option value="title">Title</option>
            <option value="year">Year</option>
            <option value="rating">My rating</option>
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <Empty title={filter || kind !== 'all' || style !== 'any' ? 'No matches' : `Your ${STATUS_LABEL[tab].toLowerCase()} is empty`}>
          <button className="btn primary" onClick={() => go('search')}>
            Find a title
          </button>
        </Empty>
      ) : (
        <div className="grid">
          {visible.map((i) => (
            <PosterCard
              key={i.id}
              title={i.title}
              path={i.posterPath}
              custom={i.customPoster}
              sub={tab === 'watching' ? formatProgress(i) : [i.year, i.rating ? '★'.repeat(i.rating) : ''].filter(Boolean).join(' · ')}
              onClick={() => openItem(i.id)}
            >
              {tab === 'watching' && i.type === 'tv' && (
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
              {tab !== 'watched' && (
                <button
                  className="icon-btn"
                  aria-label="Move to Watched"
                  title="Mark as watched"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateItem(i.id, { status: 'watched' });
                  }}
                >
                  ✓
                </button>
              )}
              <button
                className="icon-btn danger"
                aria-label={`Remove ${i.title}`}
                title="Remove"
                onClick={(e) => {
                  e.stopPropagation();
                  removeWithUndo(i.id);
                }}
              >
                <Trash2 size={16} />
              </button>
            </PosterCard>
          ))}
        </div>
      )}
    </div>
  );
}
