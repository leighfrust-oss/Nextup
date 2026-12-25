import { useState, type ReactNode } from 'react';
import { posterUrl } from '../lib/tmdbMap';
import type { BadgeTone } from '../lib/dates';

function hue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function Poster({
  title,
  path,
  custom,
  size = 'w342',
}: {
  title: string;
  path?: string | null;
  custom?: string;
  size?: 'w92' | 'w185' | 'w342' | 'w500';
}) {
  const [failed, setFailed] = useState(false);
  const src = custom || (path && !failed ? posterUrl(path, size) : null);
  if (src) {
    return <img className="poster" src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />;
  }
  const h = hue(title);
  return (
    <div
      className="poster poster-fallback"
      style={{ background: `linear-gradient(160deg, hsl(${h} 45% 32%), hsl(${(h + 40) % 360} 50% 18%))` }}
      aria-hidden="true"
    >
      <span>{title}</span>
    </div>
  );
}

export function PosterCard({
  title,
  path,
  custom,
  badge,
  sub,
  onClick,
  children,
}: {
  title: string;
  path?: string | null;
  custom?: string;
  badge?: { label: string; tone: BadgeTone };
  sub?: string;
  onClick: () => void;
  /** Small icon buttons shown over the poster on hover. */
  children?: ReactNode;
}) {
  return (
    <div className="card">
      <button className="card-main" onClick={onClick} aria-label={`Open ${title}`}>
        <div className="card-art">
          <Poster title={title} path={path} custom={custom} />
          {badge && <span className={`badge badge-${badge.tone}`}>{badge.label}</span>}
        </div>
        <div className="card-title">{title}</div>
        {sub && <div className="card-sub">{sub}</div>}
      </button>
      {children && <div className="card-actions">{children}</div>}
    </div>
  );
}
