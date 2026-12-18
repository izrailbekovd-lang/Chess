import { Logo } from '../components/ui';
import { navigate } from '../lib/router';
import { mistakesQueue, newLeftToday, repertoireTotals, repIndex } from '../lib/repertoire';
import { useStore } from '../lib/store';
import { accuracyOf, streakDays } from '../lib/stats';
import { useT } from '../i18n';

export default function Home() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const history = useStore((s) => s.history);
  const last = useStore((s) => s.lastTraining);
  const perDay = useStore((s) => s.settings.newPerDay);
  const level = useStore((s) => s.profile.level);
  const t = useT();

  const idx = repIndex(openings);
  const totals = repertoireTotals(idx, cards);
  const fresh = Math.min(totals.unseen, newLeftToday(cards, perDay));
  const weak = mistakesQueue(idx, cards).length;
  const accuracy = accuracyOf(history);
  const streak = streakDays(history);
  const repCount = Object.keys(openings).length;

  const tiles = [
    {
      id: 'continue',
      icon: '⏵',
      title: t.homeContinue,
      text: last ? last.label : t.homeContinueNone,
      go: () => navigate(last ? last.path : 'train'),
      accent: true,
    },
    {
      id: 'today',
      icon: '📅',
      title: t.modeTitles.today,
      text: t.todayText(totals.due, fresh),
      go: () => navigate('train/today'),
      badge: totals.due + fresh || undefined,
    },
    {
      id: 'mistakes',
      icon: '🎯',
      title: t.modeTitles.mistakes,
      text: weak ? t.mistakesCount(weak) : t.noMistakesYet,
      go: () => navigate('train/mistakes'),
      disabled: !weak,
    },
    { id: 'library', icon: '📚', title: t.nav.library, text: t.homeLibraryText, go: () => navigate('library') },
    { id: 'repertoire', icon: '♞', title: t.nav.repertoire, text: t.homeRepertoireText(repCount, totals.positions), go: () => navigate('repertoire') },
    { id: 'stats', icon: '📈', title: t.nav.stats, text: accuracy === null ? t.homeStatsNone : t.homeStatsText(accuracy, streak), go: () => navigate('stats') },
  ];

  return (
    <div className="page">
      <header className="hero">
        <Logo size={56} />
        <div>
          <h1>DebutAtlas</h1>
          <p className="muted">{t.brandSubtitle}</p>
        </div>
      </header>

      <div className="due-banner card" data-testid="due-today">
        <div className="due-count">
          <div className="due-number">{totals.due}</div>
          <div className="muted small">{t.dueTodayLabel}</div>
        </div>
        <p className="small muted">{t.dueTodayHelp(fresh)}</p>
        <button className="btn primary" onClick={() => navigate('train/today')}>{t.startBtn}</button>
      </div>

      <div className="tile-grid">
        {tiles.map((x) => (
          <button key={x.id} className={`tile ${x.accent ? 'accent' : ''}`} onClick={x.go} disabled={x.disabled} data-testid={`tile-${x.id}`}>
            <span className="tile-icon" aria-hidden="true">{x.icon}</span>
            <span className="tile-body">
              <b>{x.title}</b>
              <small>{x.text}</small>
            </span>
            {x.badge ? <span className="tile-badge">{x.badge}</span> : null}
          </button>
        ))}
      </div>

      {level === 'beginner' && (
        <div className="card row gap between wrap">
          <span>{t.beginnerReminder}</span>
          <button className="btn" onClick={() => navigate('learn')}>{t.openLessons}</button>
        </div>
      )}
    </div>
  );
}
