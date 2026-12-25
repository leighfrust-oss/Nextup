import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Dices, Plus, SlidersHorizontal } from 'lucide-react';
import { Modal } from './Modal';
import { Poster } from './Poster';
import { Die } from './Die';
import { Segmented } from './common';
import { STYLE_OPTIONS } from '../lib/style';
import type { Detail, Summary } from '../lib/types';
import { makeId, yearOf } from '../lib/types';
import { closeModal, openSummary } from '../lib/ui';
import { getState, rememberRoll, setSettings, updateItem, useItems, useSettings } from '../lib/store';
import { discoverMovies, getDetail } from '../lib/tmdb';
import { rollMovie } from '../lib/dice';
import { fmtTime, toLocalInput } from '../lib/dates';
import { GENRES, LANGUAGES, VOTE_PRESETS, genreName } from '../lib/constants';
import { addFromSummary } from '../lib/actions';
import { uid } from '../lib/platform';
import { toast } from '../lib/toast';

/** 7:30 PM today, or half an hour from now if that has already passed. */
function tonightAt(now = new Date()): Date {
  const d = new Date(now);
  if (d.getHours() < 19) d.setHours(19, 30, 0, 0);
  else d.setTime(now.getTime() + 30 * 60_000);
  d.setSeconds(0, 0);
  return d;
}

export function DiceModal({ autoRoll }: { autoRoll?: boolean }) {
  const settings = useSettings();
  const items = useItems();
  const f = settings.dice;

  const [phase, setPhase] = useState<'idle' | 'rolling' | 'done' | 'error'>('idle');
  const [face, setFace] = useState(5);
  const [pick, setPick] = useState<Summary | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const run = useRef(0);

  const roll = useCallback(async () => {
    const my = ++run.current;
    setPhase('rolling');
    setError('');
    setDetail(null);

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const spin = window.setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 90);
    const pause = new Promise<void>((r) => window.setTimeout(r, reduce ? 0 : 1400));

    try {
      const st = getState();
      const { dice, region, providers } = st.settings;
      // Never pick something already watched (if asked), or something rolled very recently.
      const exclude = new Set<number>(st.recentRolls);
      if (dice.skipWatched) {
        for (const i of Object.values(st.items)) {
          if (i.type === 'movie' && i.tmdbId && i.status === 'watched' && !i.deletedAt) exclude.add(i.tmdbId);
        }
      }
      const [movie] = await Promise.all([
        rollMovie({ filters: dice, region, providers, exclude, fetchPage: discoverMovies }),
        pause,
      ]);

      if (my !== run.current) return;
      setFace(1 + Math.floor(Math.random() * 6));
      setPick(movie);
      setPhase('done');
      rememberRoll(movie.id);
      getDetail('movie', movie.id)
        .then((d) => {
          if (my === run.current) setDetail(d);
        })
        .catch(() => undefined);
    } catch (e) {
      if (my !== run.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    } finally {
      window.clearInterval(spin);
    }
  }, []);

  useEffect(() => {
    if (autoRoll) void roll();
    return () => {
      run.current++;
    };
  }, []);

  const patch = (p: Partial<typeof f>) => setSettings({ dice: { ...f, ...p } });
  const libItem = pick ? items.find((i) => i.id === makeId('movie', pick.id)) : undefined;
  const genres = detail?.genres?.length ? detail.genres : (pick?.genreIds ?? []).map(genreName).filter(Boolean);
  const hasServices = settings.providers.length > 0;

  const watchTonight = () => {
    if (!pick) return;
    const item = libItem ?? addFromSummary(pick, 'watchlist');
    const at = tonightAt();
    const current = getState().items[item.id];
    updateItem(item.id, {
      customReminders: [
        ...(current?.customReminders ?? []),
        { id: uid(), at: toLocalInput(at), label: 'Movie night', fired: false },
      ],
    });
    toast(`Reminder set for ${fmtTime(at)} tonight`);
  };

  return (
    <Modal label="Take a gamble" onClose={closeModal} wide>
      <div className="dice-wrap">
        <div className="dice-stage">
          <Die value={face} rolling={phase === 'rolling'} size={phase === 'done' ? 64 : 104} />
          {phase !== 'done' && (
            <div className="dice-actions">
              <button className="btn primary big" disabled={phase === 'rolling'} onClick={() => roll()}>
                <Dices size={18} /> {phase === 'rolling' ? 'Rolling…' : phase === 'error' ? 'Try again' : 'Roll the dice'}
              </button>
            </div>
          )}
          {phase === 'idle' && <p className="muted center">Can't decide? Roll the dice and we'll pick a movie for you.</p>}
          {phase === 'rolling' && <p className="muted center">Shuffling {f.yearFrom} to {f.yearTo}…</p>}
          {phase === 'error' && <p className="error-text center">{error}</p>}
        </div>

        {phase === 'done' && pick && (
          <div className="dice-result reveal">
            <div className="dice-poster">
              <Poster title={pick.title} path={pick.posterPath} size="w500" />
            </div>
            <div className="dice-info">
              <p className="eyebrow">Tonight, watch</p>
              <h2>
                {pick.title} <span className="muted">({yearOf(pick.date) ?? '—'})</span>
              </h2>
              <p className="meta">
                {[genres.slice(0, 3).join(', '), detail?.runtime ? `${detail.runtime} min` : '', pick.voteAverage ? `★ ${pick.voteAverage.toFixed(1)}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p className="overview clamp">{pick.overview || 'No synopsis available.'}</p>
              {detail && detail.providers.flatrate.length > 0 && (
                <p className="tiny muted">Streaming on {detail.providers.flatrate.map((p) => p.name).slice(0, 4).join(', ')}</p>
              )}
              <div className="btn-row">
                <button className="btn primary" onClick={() => roll()}>
                  <Dices size={16} /> Roll again
                </button>
                {libItem ? (
                  <button className="btn" onClick={() => openSummary(pick)}>
                    In your library · Details
                  </button>
                ) : (
                  <button className="btn" onClick={() => addFromSummary(pick)}>
                    <Plus size={16} /> Add to Watchlist
                  </button>
                )}
                <button className="btn" onClick={watchTonight}>
                  <Bell size={16} /> Watch tonight
                </button>
                {!libItem && (
                  <button className="btn ghost" onClick={() => openSummary(pick)}>
                    Details
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="dice-filters">
          <Segmented label="Style" value={f.style} options={STYLE_OPTIONS} onChange={(style) => patch({ style })} />
          <button className="btn ghost" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((v) => !v)}>
            <SlidersHorizontal size={15} /> Filters
            <span className="muted tiny">
              {' '}
              {f.yearFrom}–{f.yearTo}
              {f.genre && f.genre !== 16 ? ` · ${genreName(f.genre)}` : ''}
              {f.style === 'animation' ? ' · Animation' : f.style === 'live' ? ' · Live action' : ''}
            </span>
          </button>
          {filtersOpen && (
            <div className="form-grid">
              <label>
                From year
                <input type="number" min={1900} max={2100} value={f.yearFrom} onChange={(e) => patch({ yearFrom: Number(e.target.value) || 2000 })} />
              </label>
              <label>
                To year
                <input type="number" min={1900} max={2100} value={f.yearTo} onChange={(e) => patch({ yearTo: Number(e.target.value) || 2026 })} />
              </label>
              <label>
                Genre
                <select value={f.genre ?? ''} onChange={(e) => patch({ genre: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Any genre</option>
                  {GENRES.filter((g) => g.id !== 16).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Language
                <select value={f.language} onChange={(e) => patch({ language: e.target.value })}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                How well known
                <select value={f.minVotes} onChange={(e) => patch({ minVotes: Number(e.target.value) })}>
                  {VOTE_PRESETS.map((v) => (
                    <option key={v.votes} value={v.votes}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Max length
                <select value={f.maxRuntime ?? ''} onChange={(e) => patch({ maxRuntime: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Any length</option>
                  <option value="90">Up to 90 min</option>
                  <option value="120">Up to 2 hours</option>
                  <option value="150">Up to 2.5 hours</option>
                </select>
              </label>
              <label className="check full">
                <input type="checkbox" checked={f.skipWatched} onChange={(e) => patch({ skipWatched: e.target.checked })} />
                Skip movies I've already watched
              </label>
              <label className="check full">
                <input
                  type="checkbox"
                  checked={f.onlyMyServices}
                  disabled={!hasServices}
                  onChange={(e) => patch({ onlyMyServices: e.target.checked })}
                />
                Only movies on my streaming services {!hasServices && <span className="muted tiny">(choose them in Settings)</span>}
              </label>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
