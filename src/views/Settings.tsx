import { useEffect, useRef, useState } from 'react';
import { Check, Download, RefreshCw, Upload } from 'lucide-react';
import { PageHeader } from '../components/common';
import type { Provider, Settings as SettingsT } from '../lib/types';
import { getState, importItems, setSettings, useItems, useSettings } from '../lib/store';
import { REGION_CODES, REMIND_BEFORE_OPTIONS, regionName } from '../lib/constants';
import { listProviders, testConnection } from '../lib/tmdb';
import { logoUrl } from '../lib/tmdbMap';
import { buildBackup, downloadJson, parseBackup } from '../lib/backup';
import { bridge, isElectron, notify, openExternal } from '../lib/platform';
import { reconfigureSync, signIn, signOut, signUp, syncNow, useSync } from '../lib/sync';
import { refreshLibrary } from '../lib/refresh';
import { toast } from '../lib/toast';
import { fmtTime } from '../lib/dates';

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="settings-card">
      <h2>{title}</h2>
      {hint && <p className="muted">{hint}</p>}
      {children}
    </section>
  );
}

function TmdbSection() {
  const s = useSettings();
  const [token, setToken] = useState(s.tmdbToken);
  const [status, setStatus] = useState<'idle' | 'testing' | 'ok' | 'bad'>('idle');
  const [message, setMessage] = useState('');

  const save = async () => {
    setSettings({ tmdbToken: token.trim() });
    setStatus('testing');
    try {
      await testConnection();
      setStatus('ok');
      setMessage('Connected to TMDB.');
      void refreshLibrary();
    } catch (e) {
      setStatus('bad');
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Section
      title="Movie data (TMDB)"
      hint="Posters, release dates, episode dates and streaming info come from TMDB. It's free for personal use."
    >
      <ol className="steps tiny">
        <li>
          Sign up at{' '}
          <button className="link" onClick={() => openExternal('https://www.themoviedb.org/signup')}>
            themoviedb.org
          </button>
          .
        </li>
        <li>
          Open{' '}
          <button className="link" onClick={() => openExternal('https://www.themoviedb.org/settings/api')}>
            Settings → API
          </button>{' '}
          and request a developer key.
        </li>
        <li>Copy the long "API Read Access Token" and paste it below.</li>
      </ol>
      <label>
        API Read Access Token
        <input type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJhbGciOi…" />
      </label>
      <div className="btn-row">
        <button className="btn primary" disabled={!token.trim() || status === 'testing'} onClick={save}>
          {status === 'testing' ? 'Testing…' : 'Save and test'}
        </button>
        {status === 'ok' && (
          <span className="ok-text">
            <Check size={15} /> {message}
          </span>
        )}
        {status === 'bad' && <span className="error-text">{message}</span>}
      </div>
      <p className="tiny muted">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </Section>
  );
}

function RegionSection() {
  const s = useSettings();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!s.tmdbToken) return;
    let live = true;
    listProviders()
      .then((p) => live && (setProviders(p), setError('')))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [s.region, s.tmdbToken]);

  const toggle = (id: number) =>
    setSettings({ providers: s.providers.includes(id) ? s.providers.filter((p) => p !== id) : [...s.providers, id] });

  return (
    <Section title="Region and streaming" hint="Used for release dates, where-to-watch info, and the dice's streaming filter.">
      <div className="form-grid">
        <label>
          Country
          <select value={s.region} onChange={(e) => setSettings({ region: e.target.value, providers: [] })}>
            {REGION_CODES.map((c) => (
              <option key={c} value={c}>
                {regionName(c)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Language of titles and synopses
          <select value={s.language} onChange={(e) => setSettings({ language: e.target.value })}>
            <option value="en-US">English</option>
            <option value="en-GB">English (UK)</option>
            <option value="es-ES">Spanish</option>
            <option value="fr-FR">French</option>
            <option value="ja-JP">Japanese</option>
            <option value="ko-KR">Korean</option>
          </select>
        </label>
      </div>
      <p className="label-text">My streaming services</p>
      {!s.tmdbToken && <p className="muted tiny">Add your TMDB token first.</p>}
      {error && <p className="error-text">{error}</p>}
      <div className="prov-pick">
        {providers.map((p) => (
          <button key={p.id} className={`prov-chip${s.providers.includes(p.id) ? ' on' : ''}`} aria-pressed={s.providers.includes(p.id)} onClick={() => toggle(p.id)}>
            {p.logoPath && <img src={logoUrl(p.logoPath)} alt="" />}
            {p.name}
          </button>
        ))}
      </div>
    </Section>
  );
}

function ReminderSection() {
  const s = useSettings();
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  const [autoLaunch, setAuto] = useState(false);

  useEffect(() => {
    void bridge?.getAutoLaunch().then(setAuto);
  }, []);

  return (
    <Section title="Reminders" hint="Nextup checks every 30 seconds while it's open. Keep it running in the tray to be reminded when the window is closed.">
      <div className="form-grid">
        <label>
          Remind me at
          <input type="time" value={s.remindTime} onChange={(e) => e.target.value && setSettings({ remindTime: e.target.value })} />
        </label>
        <label>
          How early
          <select value={s.remindDaysBefore} onChange={(e) => setSettings({ remindDaysBefore: Number(e.target.value) })}>
            {REMIND_BEFORE_OPTIONS.map((o) => (
              <option key={o.days} value={o.days}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="btn-row">
        <button
          className="btn"
          onClick={() => {
            notify('Nextup', 'Reminders are working.');
            setPerm(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
          }}
        >
          Send a test notification
        </button>
        {!isElectron && perm === 'denied' && <span className="muted tiny">Notifications are blocked in this browser.</span>}
      </div>
      {isElectron && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={s.closeToTray}
              onChange={(e) => {
                setSettings({ closeToTray: e.target.checked });
                bridge?.setCloseToTray(e.target.checked);
              }}
            />
            Keep running in the system tray when I close the window
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={autoLaunch}
              onChange={async (e) => setAuto(await bridge!.setAutoLaunch(e.target.checked))}
            />
            Start Nextup when I sign in to Windows (installed app only)
          </label>
        </>
      )}
    </Section>
  );
}

function SyncSection() {
  const s = useSettings();
  const sync = useSync();
  const [url, setUrl] = useState(s.supabaseUrl);
  const [key, setKey] = useState(s.supabaseKey);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const saveKeys = () => {
    setSettings({ supabaseUrl: url.trim().replace(/\/+$/, ''), supabaseKey: key.trim() });
    reconfigureSync();
    setMsg('Saved. Now sign in or create an account.');
  };

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg('');
    try {
      const out = await fn();
      if (out) setMsg(out);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const configured = !!(s.supabaseUrl && s.supabaseKey);

  return (
    <Section title="Sync between devices" hint="Optional. Sign in with the same account on every device and your lists and reminders stay in step. Without it, everything is saved on this device only.">
      <div className="form-grid">
        <label className="full">
          Supabase project URL
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://abcdxyz.supabase.co" spellCheck={false} />
        </label>
        <label className="full">
          Supabase anon (public) key
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} spellCheck={false} autoComplete="off" />
        </label>
      </div>
      <div className="btn-row">
        <button className="btn" disabled={!url.trim() || !key.trim()} onClick={saveKeys}>
          Save project details
        </button>
      </div>

      {configured && sync.email && (
        <div className="sync-status">
          <p>
            Signed in as <strong>{sync.email}</strong>
          </p>
          <p className="muted tiny">
            {sync.phase === 'syncing' && 'Syncing…'}
            {sync.phase === 'idle' && (sync.lastSync ? `Up to date · last synced ${fmtTime(new Date(sync.lastSync))}` : 'Connected')}
            {sync.phase === 'error' && <span className="error-text">{sync.error}</span>}
          </p>
          <div className="btn-row">
            <button className="btn" onClick={() => void syncNow()}>
              <RefreshCw size={15} /> Sync now
            </button>
            <button className="btn ghost" onClick={() => run(async () => void (await signOut()))}>
              Sign out
            </button>
          </div>
        </div>
      )}

      {configured && !sync.email && (
        <form
          className="sync-auth"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => signIn(email.trim(), password));
          }}
        >
          <div className="form-grid">
            <label>
              Email
              <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label>
              Password
              <input type="password" autoComplete="current-password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
          </div>
          <div className="btn-row">
            <button type="submit" className="btn primary" disabled={busy}>
              Sign in
            </button>
            <button type="button" className="btn" disabled={busy || !email || password.length < 6} onClick={() => run(() => signUp(email.trim(), password))}>
              Create account
            </button>
          </div>
        </form>
      )}
      {msg && <p className="muted tiny">{msg}</p>}
      {sync.phase === 'error' && !sync.email && <p className="error-text">{sync.error}</p>}
    </Section>
  );
}

function DataSection() {
  const items = useItems();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <Section title="Your data" hint={`${items.length} titles on this device.`}>
      <div className="btn-row">
        <button
          className="btn"
          onClick={() => {
            const st = getState();
            downloadJson(`nextup-backup-${new Date().toISOString().slice(0, 10)}.json`, buildBackup(Object.values(st.items), st.settings));
          }}
        >
          <Download size={15} /> Export backup
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          <Upload size={15} /> Import backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const n = importItems(parseBackup(await file.text()));
              toast(n > 0 ? `Imported ${n} title${n === 1 ? '' : 's'}` : 'Nothing new in that backup');
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Could not import that file.');
            }
          }}
        />
      </div>
      <p className="tiny muted">Backups never include your TMDB token or Supabase keys.</p>
    </Section>
  );
}

function AppearanceSection() {
  const s = useSettings();
  const [version, setVersion] = useState('');
  useEffect(() => {
    void bridge?.version().then(setVersion);
  }, []);
  return (
    <Section title="Appearance">
      <label>
        Theme
        <select value={s.theme} onChange={(e) => setSettings({ theme: e.target.value as SettingsT['theme'] })}>
          <option value="system">Match my device</option>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
      </label>
      {version && <p className="tiny muted">Nextup {version}</p>}
    </Section>
  );
}

export function SettingsView() {
  return (
    <div className="settings">
      <PageHeader title="Settings" />
      <TmdbSection />
      <RegionSection />
      <ReminderSection />
      <SyncSection />
      <DataSection />
      <AppearanceSection />
    </div>
  );
}
