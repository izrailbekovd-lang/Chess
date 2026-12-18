import { useEffect } from 'react';
import { navigate, useRoute } from './lib/router';
import { updateSettings, useStore } from './lib/store';
import Home from './views/Home';
import Library from './views/Library';
import Settings from './views/Settings';
import Study from './views/Study';
import Train, { TrainPicker } from './views/Train';
import type { Side } from './lib/tree';
import { LANGS, useLang, useT } from './i18n';

const NAV = [
  { key: '', id: 'home', icon: '⌂' },
  { key: 'train', id: 'train', icon: '▶' },
  { key: 'study', id: 'study', icon: '📖' },
  { key: 'library', id: 'library', icon: '☰' },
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
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#16181d' : '#f5f4f0');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return theme;
}

export default function App() {
  const route = useRoute();
  const theme = useTheme();
  const t = useT();
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.homeTitle;
  }, [lang, t]);
  const [section, a, b] = route.parts;
  const active = section ?? '';

  let view;
  if (section === 'train') {
    if (a === 'today') view = <Train key="today" mode="today" />;
    else if (a === 'mistakes') view = <Train key={'m' + (route.query.get('o') ?? '')} mode="mistakes" openingId={route.query.get('o') ?? undefined} />;
    else if (a === 'o' && b) {
      const side = (route.query.get('side') as Side | null) ?? undefined;
      view = <Train key={b + side} mode="opening" openingId={b} side={side === 'b' || side === 'w' ? side : undefined} />;
    } else view = <TrainPicker />;
  } else if (section === 'study') view = <Study key={a ?? 'none'} openingId={a} />;
  else if (section === 'library') view = <Library />;
  else if (section === 'settings') view = <Settings />;
  else view = <Home />;

  const isDark = document.documentElement.dataset.theme === 'dark';

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => navigate('')}>
          <span className="brand-mark">♞</span>
          <span>{t.brand}</span>
        </button>
        <nav className="topnav">
          {NAV.map((n) => (
            <button key={n.key} className={active === n.key ? 'active' : ''} onClick={() => navigate(n.key)}>
              {t.nav[n.id]}
            </button>
          ))}
        </nav>
        <LangSwitch />
        <button
          className="btn icon ghost"
          title={t.toggleTheme}
          aria-label={t.toggleTheme}
          onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
          data-theme-mode={theme}
        >
          {isDark ? '☀' : '☾'}
        </button>
      </header>
      <main className="app-main">{view}</main>
      <nav className="bottomnav">
        {NAV.map((n) => (
          <button key={n.key} className={active === n.key ? 'active' : ''} onClick={() => navigate(n.key)}>
            <span className="bn-icon">{n.icon}</span>
            <span className="bn-label">{t.nav[n.id]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
