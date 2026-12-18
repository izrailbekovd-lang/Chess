import { Logo } from '../components/ui';
import { navigate } from '../lib/router';
import { setProfile, useStore, type Level } from '../lib/store';
import { openingName, useLang, useT } from '../i18n';

/** Built-in openings suggested as first trainings (they are in the repertoire from the first start). */
const STARTERS = ['Итальянская партия', 'Лондонская система', 'Защита Каро-Канн'];

function Starters() {
  const openings = useStore((s) => s.openings);
  const t = useT();
  const lang = useLang();
  const list = STARTERS.map((name) => Object.values(openings).find((o) => o.builtin && o.name === name)).filter((o) => !!o);
  if (!list.length) return <p className="muted small">{t.startersMissing}</p>;
  return (
    <div className="starter-list">
      {list.map((o) => (
        <button key={o.id} className="tile" onClick={() => navigate(`train/line?src=rep&o=${o.id}&opp=random`)} data-testid="starter">
          <span className="tile-icon" aria-hidden="true">{o.side === 'w' ? '♔' : '♚'}</span>
          <span className="tile-body">
            <b>{openingName(o, lang)}</b>
            <small>{o.side === 'w' ? t.forWhite : t.forBlack}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

export default function Welcome() {
  const t = useT();
  const choose = (level?: Level) => {
    setProfile({ level, onboarded: true });
    navigate(level === 'beginner' ? 'learn' : '');
  };
  const levels: { id: Level; icon: string }[] = [
    { id: 'beginner', icon: '🌱' },
    { id: 'amateur', icon: '♟' },
    { id: 'advanced', icon: '🏆' },
  ];
  return (
    <div className="page narrow welcome" data-testid="welcome">
      <div className="hero center">
        <Logo size={72} />
        <h1>DebutAtlas</h1>
        <p className="muted">{t.brandSubtitle}</p>
      </div>
      <div className="card">
        <h2>{t.welcomeTitle}</h2>
        <p className="muted">{t.welcomeText}</p>
        <div className="level-list">
          {levels.map((l) => (
            <button key={l.id} className="tile" onClick={() => choose(l.id)} data-testid={`level-${l.id}`}>
              <span className="tile-icon" aria-hidden="true">{l.icon}</span>
              <span className="tile-body">
                <b>{t.levels[l.id]}</b>
                <small>{t.levelText[l.id]}</small>
              </span>
            </button>
          ))}
        </div>
        <button className="btn ghost" onClick={() => choose(undefined)} data-testid="skip-onboarding">{t.skip}</button>
      </div>
    </div>
  );
}

export function Learn() {
  const t = useT();
  return (
    <div className="page narrow">
      <h1>{t.learnTitle}</h1>
      <p className="muted">{t.learnIntro}</p>
      {t.lessons.map((l, i) => (
        <section key={i} className="card lesson">
          <h2>
            <span className="lesson-num">{i + 1}</span> {l.title}
          </h2>
          {l.text.map((p, j) => (
            <p key={j}>{p}</p>
          ))}
        </section>
      ))}
      <section className="card">
        <h2>{t.startersTitle}</h2>
        <p className="muted small">{t.startersText}</p>
        <Starters />
      </section>
      <div className="row gap wrap">
        <button className="btn primary" onClick={() => navigate('')}>{t.toHome}</button>
        <button className="btn" onClick={() => navigate('library')}>{t.nav.library}</button>
      </div>
    </div>
  );
}
