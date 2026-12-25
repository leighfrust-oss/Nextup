import { useEffect, useState } from 'react';
import { ExternalLink, Plus, Star, Trash2, X } from 'lucide-react';
import { Modal } from './Modal';
import { Poster } from './Poster';
import { Segmented, TypeIcon } from './common';
import type { Detail, Item, MediaType, Provider, Status } from '../lib/types';
import { makeId } from '../lib/types';
import { closeModal } from '../lib/ui';
import { updateItem, upsertNew, useItem, useSettings } from '../lib/store';
import { getDetail } from '../lib/tmdb';
import { detailToFields, logoUrl } from '../lib/tmdbMap';
import { dateBadge, fmtLong, todayStr, toLocalInput } from '../lib/dates';
import { itemDate } from '../lib/events';
import { advance, episodesIn, formatProgress } from '../lib/progress';
import { STATUS_LABEL, removeWithUndo, stepEpisode } from '../lib/actions';
import { notify, openExternal, resizeImage, uid } from '../lib/platform';
import { toast } from '../lib/toast';

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: 'watchlist', label: STATUS_LABEL.watchlist },
  { value: 'watching', label: STATUS_LABEL.watching },
  { value: 'watched', label: STATUS_LABEL.watched },
];

function Providers({ detail, region }: { detail: Detail | null; region: string }) {
  if (!detail) return null;
  const { flatrate, rent, buy } = detail.providers;
  const row = (label: string, list: Provider[]) =>
    list.length > 0 && (
      <div className="prov-row">
        <span className="prov-label">{label}</span>
        <div className="prov-list">
          {list.map((p) => (
            <span key={p.id} className="prov" title={p.name}>
              {p.logoPath ? <img src={logoUrl(p.logoPath)} alt="" /> : null}
              <span>{p.name}</span>
            </span>
          ))}
        </div>
      </div>
    );
  const any = flatrate.length + rent.length + buy.length > 0;
  return (
    <section className="block">
      <h3>Where to watch in {region}</h3>
      {any ? (
        <>
          {row('Stream', flatrate)}
          {row('Rent', rent)}
          {row('Buy', buy)}
        </>
      ) : (
        <p className="muted">Not listed for {region} yet.</p>
      )}
      <p className="tiny muted">Availability data from JustWatch via TMDB.</p>
    </section>
  );
}

function CustomFields({ item }: { item: Item }) {
  const [title, setTitle] = useState(item.title);
  const [overview, setOverview] = useState(item.overview ?? '');
  return (
    <section className="block">
      <h3>Details</h3>
      <div className="form-grid">
        <label>
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== item.title && updateItem(item.id, { title: title.trim() })}
          />
        </label>
        <label>
          Type
          <select value={item.type} onChange={(e) => updateItem(item.id, { type: e.target.value as MediaType })}>
            <option value="movie">Movie</option>
            <option value="tv">Series</option>
          </select>
        </label>
        <label>
          {item.type === 'movie' ? 'Release date' : 'Next episode or premiere date'}
          <input
            type="date"
            value={item.type === 'tv' ? (item.nextEpisode?.date ?? item.releaseDate ?? '') : (item.releaseDate ?? '')}
            onChange={(e) => {
              const v = e.target.value || undefined;
              updateItem(
                item.id,
                item.type === 'tv'
                  ? { releaseDate: v, nextEpisode: null, year: v ? Number(v.slice(0, 4)) : undefined }
                  : { releaseDate: v, year: v ? Number(v.slice(0, 4)) : undefined },
              );
            }}
          />
        </label>
        <label>
          Poster image
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                updateItem(item.id, { customPoster: await resizeImage(file) });
              } catch (err) {
                toast(err instanceof Error ? err.message : 'Could not use that image.');
              }
            }}
          />
        </label>
      </div>
      <label className="full">
        Overview
        <textarea
          rows={3}
          value={overview}
          onChange={(e) => setOverview(e.target.value)}
          onBlur={() => overview !== (item.overview ?? '') && updateItem(item.id, { overview })}
        />
      </label>
    </section>
  );
}

function Reminders({ item }: { item: Item }) {
  const settings = useSettings();
  const [at, setAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(20, 0, 0, 0);
    return toLocalInput(d);
  });
  const [label, setLabel] = useState('');
  const pending = item.customReminders.filter((r) => !r.fired);

  return (
    <section className="block">
      <h3>Reminders</h3>
      <label className="switch-row">
        <input
          type="checkbox"
          checked={item.remind}
          onChange={(e) => {
            updateItem(item.id, { remind: e.target.checked });
            if (e.target.checked) notify('Reminders are on', `We'll let you know about "${item.title}".`);
          }}
        />
        <span>
          {item.type === 'movie'
            ? `Remind me on release day at ${settings.remindTime}`
            : 'Remind me when a new episode airs'}
          <span className="muted tiny"> (time and lead days are in Settings)</span>
        </span>
      </label>
      {pending.length > 0 && (
        <ul className="reminder-list">
          {pending.map((r) => (
            <li key={r.id}>
              <span>
                {new Date(r.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                {r.label ? ` · ${r.label}` : ''}
              </span>
              <button
                className="icon-btn"
                aria-label="Delete reminder"
                onClick={() => updateItem(item.id, { customReminders: item.customReminders.filter((x) => x.id !== r.id) })}
              >
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="reminder-add">
        <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} aria-label="Reminder date and time" />
        <input placeholder="Note (optional)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Reminder note" />
        <button
          className="btn"
          disabled={!at}
          onClick={() => {
            updateItem(item.id, {
              customReminders: [...item.customReminders, { id: uid(), at, label: label.trim() || undefined, fired: false }],
            });
            setLabel('');
            toast('Reminder added');
          }}
        >
          <Plus size={16} /> Add
        </button>
      </div>
    </section>
  );
}

function Progress({ item }: { item: Item }) {
  const p = item.progress ?? { season: 1, episode: 0 };
  const total = episodesIn(item, p.season);
  return (
    <section className="block">
      <h3>Progress</h3>
      <p className="muted">{formatProgress(item)}</p>
      <div className="progress-row">
        <label>
          Season
          <input
            type="number"
            min={1}
            value={p.season}
            onChange={(e) => updateItem(item.id, { progress: { season: Math.max(1, Number(e.target.value) || 1), episode: p.episode } })}
          />
        </label>
        <label>
          Episode
          <input
            type="number"
            min={0}
            max={total}
            value={p.episode}
            onChange={(e) => updateItem(item.id, { progress: { season: p.season, episode: Math.max(0, Number(e.target.value) || 0) } })}
          />
        </label>
        <button className="btn primary" onClick={() => stepEpisode(item)}>
          <Plus size={16} /> Watched next episode
        </button>
      </div>
      {advance(item).finished && <p className="tiny muted">That would be the last episode of the series.</p>}
    </section>
  );
}

function Notes({ item }: { item: Item }) {
  const [notes, setNotes] = useState(item.notes ?? '');
  useEffect(() => setNotes(item.notes ?? ''), [item.id, item.notes]);
  return (
    <section className="block">
      <h3>Your notes</h3>
      <textarea
        rows={3}
        placeholder="Who recommended it, where you stopped, what you thought…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={() => notes !== (item.notes ?? '') && updateItem(item.id, { notes })}
      />
    </section>
  );
}

export function TitleModal({ itemId, tmdb }: { itemId?: string; tmdb?: { type: MediaType; id: number } }) {
  const item = useItem(itemId ?? (tmdb ? makeId(tmdb.type, tmdb.id) : undefined));
  const settings = useSettings();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');

  const refType = item ? (item.tmdbId ? item.type : undefined) : tmdb?.type;
  const refId = item ? item.tmdbId : tmdb?.id;

  useEffect(() => {
    setDetail(null);
    setError('');
    if (!refType || !refId) return;
    let live = true;
    getDetail(refType, refId)
      .then((d) => live && setDetail(d))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [refType, refId, settings.region, settings.tmdbToken]);

  const type = item?.type ?? detail?.type ?? tmdb?.type ?? 'movie';
  const title = item?.title ?? detail?.title ?? (error ? 'Could not load' : 'Loading…');
  const overview = (item?.overview || detail?.overview) ?? '';
  const releaseDate = item?.releaseDate ?? detail?.date;
  const nextEp = item ? item.nextEpisode : detail?.nextEpisode;
  const runtime = item?.runtime ?? detail?.runtime;
  const genres = item?.genres?.length ? item.genres : (detail?.genres ?? []);
  const tvStatus = item?.tvStatus ?? detail?.tvStatus;
  const today = todayStr();

  const when = item
    ? itemDate({ ...item, releaseDate, nextEpisode: nextEp }, today)
    : type === 'movie'
      ? releaseDate
      : (nextEp?.date ?? (releaseDate && releaseDate >= today ? releaseDate : undefined));
  const whenLabel = (() => {
    if (!when) return '';
    const past = when < today;
    if (type === 'movie') return `${past ? 'Released' : 'Releases'} ${fmtLong(when)}`;
    if (nextEp?.date) return `S${nextEp.season} E${nextEp.episode} ${past ? 'aired' : 'airs'} ${fmtLong(when)}`;
    return `Premieres ${fmtLong(when)}`;
  })();

  const meta = [
    type === 'movie' ? 'Movie' : 'Series',
    (releaseDate ?? '').slice(0, 4),
    runtime ? `${runtime} min` : '',
    genres.slice(0, 3).join(', '),
  ].filter(Boolean);

  const addWith = (status: Status) => {
    if (!detail) return;
    const added = upsertNew({
      ...detailToFields(detail),
      id: makeId(detail.type, detail.id),
      tmdbId: detail.id,
      type: detail.type,
      title: detail.title,
      status,
      remind: true,
      progress: detail.type === 'tv' ? { season: 1, episode: 0 } : undefined,
    });
    toast(`Added "${added.title}" to ${STATUS_LABEL[status]}`);
  };

  const tmdbLink = refType && refId ? `https://www.themoviedb.org/${refType}/${refId}` : null;

  return (
    <Modal label={title} onClose={closeModal} wide>
      <div className="title-grid">
        <div className="title-poster">
          <Poster title={title} path={item?.posterPath ?? detail?.posterPath} custom={item?.customPoster} size="w500" />
        </div>
        <div className="title-body">
          <h2>{title}</h2>
          <p className="meta">
            <TypeIcon type={type} /> {meta.join(' · ')}
          </p>
          {detail?.tagline && <p className="tagline">{detail.tagline}</p>}
          {whenLabel && (
            <p className="when">
              <span className={`badge-inline badge-${dateBadge(when!).tone}`}>{dateBadge(when!).label}</span> {whenLabel}
            </p>
          )}
          {!whenLabel && type === 'tv' && tvStatus && <p className="muted">{tvStatus}</p>}
          {overview && <p className="overview">{overview}</p>}
          {error && <p className="error-text">{error}</p>}

          {!item && (
            <div className="btn-row">
              <button className="btn primary" disabled={!detail} onClick={() => addWith('watchlist')}>
                <Plus size={16} /> Add to Watchlist
              </button>
              <button className="btn" disabled={!detail} onClick={() => addWith('watching')}>
                Start watching
              </button>
              <button className="btn" disabled={!detail} onClick={() => addWith('watched')}>
                Already watched
              </button>
            </div>
          )}

          <Providers detail={detail} region={settings.region} />

          {item && (
            <>
              <section className="block">
                <h3>Status</h3>
                <Segmented
                  label="Status"
                  value={item.status}
                  options={STATUS_OPTIONS}
                  onChange={(status) => updateItem(item.id, { status })}
                />
              </section>

              {item.type === 'tv' && <Progress item={item} />}

              <section className="block">
                <h3>Your rating</h3>
                <div className="stars" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      role="radio"
                      aria-checked={item.rating === n}
                      aria-label={`${n} star${n > 1 ? 's' : ''}`}
                      className={`icon-btn star${(item.rating ?? 0) >= n ? ' on' : ''}`}
                      onClick={() => updateItem(item.id, { rating: item.rating === n ? undefined : n })}
                    >
                      <Star size={22} fill={(item.rating ?? 0) >= n ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </section>

              <Reminders item={item} />
              <Notes item={item} />
              {item.id.startsWith('custom-') && <CustomFields item={item} />}
            </>
          )}

          <div className="btn-row footer-row">
            {tmdbLink && (
              <button className="btn ghost" onClick={() => openExternal(tmdbLink)}>
                <ExternalLink size={15} /> View on TMDB
              </button>
            )}
            {item && (
              <button
                className="btn danger"
                onClick={() => {
                  removeWithUndo(item.id);
                  closeModal();
                }}
              >
                <Trash2 size={15} /> Remove from library
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
