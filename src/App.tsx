import { useEffect } from 'react';
import { Bell, CalendarDays, Compass, Dices, Home as HomeIcon, Library as LibraryIcon, Search as SearchIcon, Settings as SettingsIcon } from 'lucide-react';
import { go, openDice, openItem, ui, type View } from './lib/ui';
import { useSettings } from './lib/store';
import { bridge } from './lib/platform';
import { startReminders } from './lib/reminders';
import { startRefreshLoop } from './lib/refresh';
import { startSync, syncStore } from './lib/sync';
import { Home } from './views/Home';
import { Upcoming } from './views/Upcoming';
import { Library } from './views/Library';
import { CalendarView } from './views/Calendar';
import { Search } from './views/Search';
import { Discover } from './views/Discover';
import { SettingsView } from './views/Settings';
import { TitleModal } from './components/TitleModal';
import { DiceModal } from './components/DiceModal';
import { CustomModal } from './components/CustomModal';
import { Toaster } from './components/Toaster';

const NAV: { view: View; label: string; icon: typeof HomeIcon }[] = [
  { view: 'home', label: 'Home', icon: HomeIcon },
  { view: 'upcoming', label: 'Upcoming', icon: Bell },
  { view: 'library', label: 'Library', icon: LibraryIcon },
  { view: 'calendar', label: 'Calendar', icon: CalendarDays },
  { view: 'discover', label: 'Discover', icon: Compass },
  { view: 'search', label: 'Search', icon: SearchIcon },
  { view: 'settings', label: 'Settings', icon: SettingsIcon },
];

function applyTheme(theme: string) {
  document.documentElement.dataset.theme = theme;
}

export default function App() {
  const settings = useSettings();
  const { view, modal } = ui.use();
  const sync = syncStore.use();

  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  useEffect(() => {
    bridge?.setCloseToTray(settings.closeToTray);
  }, [settings.closeToTray]);

  useEffect(() => {
    startReminders();
    startRefreshLoop();
    startSync();
    const offNav = bridge?.onNavigate(({ itemId }) => openItem(itemId));
    const offAction = bridge?.onAction((a) => a === 'dice' && openDice({ autoRoll: true }));
    return () => {
      offNav?.();
      offAction?.();
    };
  }, []);

  const content = (() => {
    switch (view) {
      case 'upcoming':
        return <Upcoming />;
      case 'library':
        return <Library />;
      case 'calendar':
        return <CalendarView />;
      case 'discover':
        return <Discover />;
      case 'search':
        return <Search />;
      case 'settings':
        return <SettingsView />;
      default:
        return <Home />;
    }
  })();

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">Nextup</div>
        {NAV.map(({ view: v, label, icon: Icon }) => (
          <button key={v} className={`nav-btn${view === v ? ' active' : ''}`} aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
        <div className="nav-spacer" />
        <button className="nav-btn dice-btn" onClick={() => openDice({ autoRoll: true })} title="Roll the dice">
          <Dices size={19} aria-hidden="true" />
          <span>Roll the dice</span>
        </button>
        {sync.phase !== 'off' && (
          <div className="sync-dot" title={sync.error ?? sync.phase}>
            <span className={`dot ${sync.phase}`} />
            <span className="tiny">
              {sync.phase === 'syncing' ? 'Syncing' : sync.phase === 'error' ? 'Sync problem' : sync.email ? 'Synced' : 'Not signed in'}
            </span>
          </div>
        )}
      </nav>

      <main className="main" id="main">
        {content}
      </main>

      <button className="fab" aria-label="Roll the dice" onClick={() => openDice({ autoRoll: true })}>
        <Dices size={24} />
      </button>

      {modal?.kind === 'title' && <TitleModal key={modal.itemId ?? `${modal.tmdb?.type}-${modal.tmdb?.id}`} itemId={modal.itemId} tmdb={modal.tmdb} />}
      {modal?.kind === 'dice' && <DiceModal autoRoll={modal.autoRoll} />}
      {modal?.kind === 'custom' && <CustomModal />}
      <Toaster />
    </div>
  );
}
