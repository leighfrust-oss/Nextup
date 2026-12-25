import type { ReactNode } from 'react';
import { Bell, BellOff, Film, Tv } from 'lucide-react';
import type { Item, MediaType } from '../lib/types';
import { updateItem } from '../lib/store';
import { notify } from '../lib/platform';
import { ui } from '../lib/ui';
import { STYLE_OPTIONS } from '../lib/style';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      <div className="page-head-actions">{children}</div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

export function TypeIcon({ type, size = 14 }: { type: MediaType; size?: number }) {
  return type === 'movie' ? <Film size={size} aria-label="Movie" /> : <Tv size={size} aria-label="Series" />;
}

export function BellToggle({ item }: { item: Item }) {
  return (
    <button
      className={`icon-btn${item.remind ? ' on' : ''}`}
      aria-pressed={item.remind}
      aria-label={item.remind ? 'Turn reminder off' : 'Turn reminder on'}
      title={item.remind ? 'Reminder on' : 'Reminder off'}
      onClick={(e) => {
        e.stopPropagation();
        updateItem(item.id, { remind: !item.remind });
        if (!item.remind) notify('Reminders are on', `We'll let you know about "${item.title}".`);
      }}
    >
      {item.remind ? <Bell size={17} /> : <BellOff size={17} />}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && <span className="count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** All / Live action / Animation. Shared by Library, Discover and Search. */
export function StyleToggle() {
  const style = ui.use().style;
  return (
    <Segmented label="Style" value={style} options={STYLE_OPTIONS} onChange={(v) => ui.set((s) => ({ ...s, style: v }))} />
  );
}
