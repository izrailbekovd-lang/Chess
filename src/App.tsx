import { useEffect } from 'react';
import { navigate, useRoute } from './lib/router';
import { updateSettings, useStore } from './lib/store';
import { Logo } from './components/ui';
import Home from './views/Home';
import Library from './views/Library';
import LibraryGroupView from './views/LibraryGroup';
import Repertoire from './views/Repertoire';
import Settings from './views/Settings';
import Stats from './views/Stats';
import Study, { LibraryStudy } from './views/Study';
import TrainHub from './views/TrainHub';
import TrainSetup from './views/TrainSetup';
import TrainLine from './views/TrainLine';
import TrainDrill from './views/TrainDrill';
import Welcome, { Learn } from './views/Welcome';
import { LANGS, useLang, useT } from './i18n';

const NAV = [
  { key: '', id: 'home', icon: '⌂' },
  { key: 'library', id: 'library', icon: '📚' },
  { key: 'train', id: 'train', icon: '▶' },
  { key: 'repertoire', id: 'repertoire', icon: '♞' },
  { key: 'stats', id: 'stats', icon: '📈' },
  { key: 'settings', id: 'settings', icon: '⚙' },
] as const;

export function LangSwitch({ className = '' }: { className?: string }) {
  const lang = useLang();
  const t = useT();
  return (
    <div className={`segmented lang-switch ${className}`} role="group" aria-label={t.language}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          className={lang === l.code ? 'on' : ''}
          aria-pressed={lang === l.code}
          title={l.label}
          lang={l.code}
          onClick={() => updateSettings({ lang: l.code })}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

function useTheme() {
  const theme = useStore((s) => s.settings.theme);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121513' : '#f6f5f1');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return theme;
}

function ThemeToggle() {
  const t = useT();
  const theme = useTheme();
  const isDark = document.documentElement.dataset.theme === 'dark';
  return (
    <button
      className="btn icon ghost"
      title={t.toggleTheme}
      aria-label={t.toggleTheme}
      onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
      data-theme-mode={theme}
    >
      {isDark ? '☀' : '☾'}
    </button>
  );
}

function routeView(parts: string[], query: URLSearchParams, onboarded: boolean) {
  const [section, a, b] = parts;
  const key = parts.join('/') + '?' + query.toString();
  switch (section) {
    case 'library':
      if (a === 'g' && b) return <LibraryGroupView key={key} groupId={b} />;
      if (a === 'study' && b) return <LibraryStudy key={key} groupId={b} entry={query.get('e')} branch={query.get('b')} />;
      return <Library key={key} initialFilter={query.get('first')} />;
    case 'repertoire':
      return <Repertoire />;
    case 'study':
      return <Study key={a ?? 'none'} openingId={a} nodeId={query.get('node') ?? undefined} />;
    case 'train':
      if (a === 'setup') return <TrainSetup key={key} query={query} />;
      if (a === 'line') return <TrainLine key={key} query={query} />;
      if (a === 'today' || a === 'mistakes' || a === 'quick' || a === 'memory' || a === 'repeat') return <TrainDrill key={key} mode={a} query={query} />;
      if (a === 'o' && b) {
        // links of the first version: #/train/o/<id>?side=w
        return <TrainLine key={key} query={new URLSearchParams({ src: 'rep', o: b })} />;
      }
      return <TrainHub />;
    case 'stats':
      return <Stats />;
    case 'settings':
      return <Settings />;
    case 'welcome':
      return <Welcome />;
    case 'learn':
      return <Learn />;
    default:
      return onboarded ? <Home /> : <Welcome />;
  }
}

export default function App() {
  const route = useRoute();
  const t = useT();
  const lang = useLang();
  const onboarded = useStore((s) => s.profile.onboarded);
  useTheme();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `DebutAtlas — ${t.brandSubtitle}`;
  }, [lang, t]);
  const section = route.parts[0] ?? '';
  const active = section === 'study' ? 'repertoire' : section === 'learn' || section === 'welcome' ? '' : section;
  const view = routeView(route.parts, route.query, onboarded);

  return (
    <div className="app">
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate('')}>
          <Logo size={36} />
          <span className="brand-text">
            <b>DebutAtlas</b>
            <small>{t.brandSubtitle}</small>
          </span>
        </button>
        <nav className="sidenav" aria-label={t.menu}>
          {NAV.map((n) => (
            <button key={n.key} className={active === n.key ? 'active' : ''} aria-current={active === n.key ? 'page' : undefined} onClick={() => navigate(n.key)}>
              <span className="nav-icon" aria-hidden="true">{n.icon}</span>
              <span>{t.nav[n.id]}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <LangSwitch />
          <ThemeToggle />
        </div>
      </aside>
      <header className="topbar">
        <button className="brand" onClick={() => navigate('')}>
          <Logo size={30} />
          <b>DebutAtlas</b>
        </button>
        <span className="spacer" />
        <LangSwitch />
        <ThemeToggle />
        <button className={`btn icon ghost ${active === 'settings' ? 'on' : ''}`} title={t.nav.settings} aria-label={t.nav.settings} onClick={() => navigate('settings')}>
          ⚙
        </button>
      </header>
      <main className="app-main">{view}</main>
      <nav className="bottomnav" aria-label={t.menu}>
        {NAV.filter((n) => n.id !== 'settings').map((n) => (
          <button key={n.key} className={active === n.key ? 'active' : ''} aria-current={active === n.key ? 'page' : undefined} onClick={() => navigate(n.key)}>
            <span className="bn-icon" aria-hidden="true">{n.icon}</span>
            <span className="bn-label">{t.navShort[n.id as Exclude<typeof n.id, 'settings'>]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
