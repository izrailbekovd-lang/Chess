import { navigate } from '../lib/router';
import { useStore, type SessionRecord } from '../lib/store';
import { countRelevant, openingStats, todayLabel } from '../lib/training';

function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function streak(history: SessionRecord[]): number {
  const days = new Set(history.map((h) => dayKey(h.date)));
  let n = 0;
  const d = new Date();
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d.getTime()))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const MODE_LABEL = { opening: 'Тренировка', today: 'На сегодня', mistakes: 'Ошибки' } as const;

export default function Home() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const history = useStore((s) => s.history);

  const list = Object.values(openings).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const stats = list.map((o) => ({ o, st: openingStats(o, cards) }));
  const today = todayLabel(list, cards);
  const weak = list.reduce((a, o) => a + countRelevant(o, cards, 'weak'), 0);
  const totalLines = stats.reduce((a, x) => a + x.st.lines, 0);
  const learnedLines = stats.reduce((a, x) => a + x.st.linesLearned, 0);
  const positions = stats.reduce((a, x) => a + x.st.positions, 0);
  const learnedPositions = stats.reduce((a, x) => a + x.st.learned, 0);
  const tot = history.reduce((a, h) => a + h.total, 0);
  const cor = history.reduce((a, h) => a + h.correct, 0);
  const accuracy = tot ? Math.round((cor / tot) * 100) : null;
  const todayCount = history.filter((h) => dayKey(h.date) === dayKey(Date.now())).length;

  return (
    <div className="page">
      <header className="hero">
        <div>
          <h1>Тренажёр дебютов</h1>
          <p className="muted">Выберите дебют и начните тренировку — приложение подскажет, что пора повторить.</p>
        </div>
      </header>

      <div className="mode-cards">
        <button className="mode-card accent" onClick={() => navigate('train/today')} data-testid="today">
          <span className="mode-icon">📅</span>
          <span>
            <b>Тренировка на сегодня</b>
            <small>{today.text}</small>
          </span>
        </button>
        <button className="mode-card" onClick={() => navigate('train/mistakes')} disabled={!weak}>
          <span className="mode-icon">🎯</span>
          <span>
            <b>Повторить ошибки</b>
            <small>{weak ? `${weak} сложных позиций` : 'Ошибок пока нет'}</small>
          </span>
        </button>
      </div>

      <div className="stats-row">
        <div className="stat card">
          <div className="stat-value">{accuracy === null ? '—' : `${accuracy}%`}</div>
          <div className="stat-label">Точность</div>
        </div>
        <div className="stat card">
          <div className="stat-value">
            {learnedLines}<small>/{totalLines}</small>
          </div>
          <div className="stat-label">Выучено вариантов</div>
        </div>
        <div className="stat card">
          <div className="stat-value">
            {learnedPositions}<small>/{positions}</small>
          </div>
          <div className="stat-label">Выучено позиций</div>
        </div>
        <div className="stat card">
          <div className="stat-value">{streak(history)}</div>
          <div className="stat-label">Дней подряд · сегодня {todayCount}</div>
        </div>
      </div>

      <div className="row between section-head">
        <h2>Мои дебюты</h2>
        <button className="btn ghost" onClick={() => navigate('library')}>Библиотека →</button>
      </div>
      <div className="opening-grid">
        {stats.map(({ o, st }) => {
          const pct = st.positions ? Math.round((st.learned / st.positions) * 100) : 0;
          return (
            <div key={o.id} className="card opening-card">
              <div className="row gap between">
                <div className="row gap minw0">
                  <span className={`side-dot ${o.side}`} />
                  <h3 className="ellipsis">{o.name}</h3>
                </div>
                <span className="muted small nowrap">{pct}%</span>
              </div>
              <div className="progress">
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="meta small muted">
                <span>{st.lines} вар.</span>
                {st.due > 0 && <span className="due">повторить: {st.due}</span>}
                {st.unseen > 0 && <span>новых: {st.unseen}</span>}
              </div>
              <div className="row gap">
                <button className="btn primary" onClick={() => navigate(`train/o/${o.id}?side=${o.side}`)} data-testid="start-opening">▶ Начать</button>
                <button className="btn" onClick={() => navigate(`study/${o.id}`)}>📖 Изучать</button>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="section-head">История тренировок</h2>
      {history.length ? (
        <div className="card history">
          {history.slice(0, 12).map((h) => (
            <div key={h.id} className="history-row">
              <span className="muted small nowrap">{new Date(h.date).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              <span className="ellipsis grow">{h.openingName}</span>
              <span className="tag">{MODE_LABEL[h.mode]}</span>
              <span className={`nowrap acc ${h.total && h.correct / h.total >= 0.8 ? 'good' : 'bad'}`}>
                {h.total ? Math.round((h.correct / h.total) * 100) : 0}% · {h.correct}/{h.total}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">Здесь появятся результаты ваших тренировок.</p>
      )}
    </div>
  );
}
