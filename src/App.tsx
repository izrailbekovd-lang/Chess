import { useEffect } from 'react';
import { navigate, useRoute } from './lib/router';
import { updateSettings, useStore } from './lib/store';
import Home from './views/Home';
import Library from './views/Library';
import Settings from './views/Settings';
import Study from './views/Study';
import Train, { TrainPicker } from './views/Train';
import type { Side } from './lib/tree';

const NAV = [
  { key: '', label: 'Главная', icon: '⌂' },
  { key: 'train', label: 'Тренировка', icon: '▶' },
  { key: 'study', label: 'Изучение', icon: '📖' },
  { key: 'library', label: 'Библиотека', icon: '☰' },
  { key: 'settings', label: 'Настройки', icon: '⚙' },
];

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
          <span>Дебюты</span>
        </button>
        <nav className="topnav">
          {NAV.map((n) => (
            <button key={n.key} className={active === n.key ? 'active' : ''} onClick={() => navigate(n.key)}>
              {n.label}
            </button>
          ))}
        </nav>
        <button
          className="btn icon ghost"
          title="Сменить тему"
          aria-label="Сменить тему"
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
            <span className="bn-label">{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
