import { useState } from 'react';
import { Modal } from './Modal';
import type { MediaType, Status } from '../lib/types';
import { closeModal, openItem } from '../lib/ui';
import { upsertNew } from '../lib/store';
import { resizeImage, uid } from '../lib/platform';
import { STATUS_LABEL } from '../lib/actions';
import { toast } from '../lib/toast';

/** For titles TMDB doesn't have: a local film, a festival screening, something you only know by name. */
export function CustomModal() {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<MediaType>('movie');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState<Status>('watchlist');
  const [remind, setRemind] = useState(true);
  const [overview, setOverview] = useState('');
  const [poster, setPoster] = useState<string | undefined>();

  const submit = () => {
    const name = title.trim();
    if (!name) return;
    const item = upsertNew({
      id: `custom-${uid()}`,
      type,
      title: name,
      status,
      remind: remind && !!date,
      releaseDate: date || undefined,
      year: date ? Number(date.slice(0, 4)) : undefined,
      overview: overview.trim() || undefined,
      customPoster: poster,
      progress: type === 'tv' ? { season: 1, episode: 0 } : undefined,
    });
    toast(`Added "${item.title}"`);
    openItem(item.id);
  };

  return (
    <Modal label="Add a custom title" onClose={closeModal}>
      <form
        className="custom-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2>Add a custom title</h2>
        <p className="muted">For anything that isn't on TMDB. You can edit it any time.</p>
        <div className="form-grid">
          <label className="full">
            Title
            <input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            Type
            <select value={type} onChange={(e) => setType(e.target.value as MediaType)}>
              <option value="movie">Movie</option>
              <option value="tv">Series</option>
            </select>
          </label>
          <label>
            Add to
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {type === 'movie' ? 'Release date' : 'Premiere or next episode date'}
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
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
                  setPoster(await resizeImage(file));
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Could not use that image.');
                }
              }}
            />
          </label>
          <label className="full">
            Notes or synopsis
            <textarea rows={3} value={overview} onChange={(e) => setOverview(e.target.value)} />
          </label>
          <label className="check full">
            <input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} disabled={!date} />
            Remind me on that date {!date && <span className="muted tiny">(pick a date first)</span>}
          </label>
        </div>
        <div className="btn-row">
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            Add title
          </button>
          <button type="button" className="btn ghost" onClick={closeModal}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
