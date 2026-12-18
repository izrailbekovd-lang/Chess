import { useState } from 'react';
import { SideBadge } from '../components/ui';
import { groupTitle, useLibrary } from '../lib/library';
import { mistakesQueue, newLeftToday, openingStats, repertoireTotals, repIndex } from '../lib/repertoire';
import { navigate } from '../lib/router';
import { useStore } from '../lib/store';
import { openingName, useLang, useT } from '../i18n';

const SIZES = [5, 10, 20];

export default function TrainHub() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const recent = useStore((s) => s.library.recent);
  const perDay = useStore((s) => s.settings.newPerDay);
  const t = useT();
  const lang = useLang();
  const lib = useLibrary();
  const [pickRandom, setPickRandom] = useState(false);

  const idx = repIndex(openings);
  const totals = repertoireTotals(idx, cards);
  const fresh = Math.min(totals.unseen, newLeftToday(cards, perDay));
  const weak = mistakesQueue(idx, cards).length;
  const hasRep = totals.positions > 0;
  const list = Object.values(openings).sort((a, b) => a.side.localeCompare(b.side) * -1 || openingName(a, lang).localeCompare(openingName(b, lang), t.locale));

  return (
    <div className="page">
      <h1>{t.trainHubTitle}</h1>

      <div className="tile-grid">
        <button className="tile accent" onClick={() => navigate('train/today')} data-testid="mode-today">
          <span className="tile-icon" aria-hidden="true">📅</span>
          <span className="tile-body">
            <b>{t.modeTitles.today}</b>
            <small>{t.todayText(totals.due, fresh)}</small>
          </span>
        </button>
        <button className="tile" onClick={() => navigate('train/mistakes')} disabled={!weak} data-testid="mode-mistakes">
          <span className="tile-icon" aria-hidden="true">🎯</span>
          <span className="tile-body">
            <b>{t.modeTitles.mistakes}</b>
            <small>{weak ? t.mistakesCount(weak) : t.noMistakesYet}</small>
          </span>
        </button>
        <div className="tile static">
          <span className="tile-icon" aria-hidden="true">⚡</span>
          <span className="tile-body">
            <b>{t.modeTitles.quick}</b>
            <small>{hasRep ? t.quickText : t.needRepertoire}</small>
            <span className="row gap">
              {SIZES.map((n) => (
                <button key={n} className="btn small" disabled={!hasRep} onClick={() => navigate(`train/quick?n=${n}`)} data-testid={`quick-${n}`}>{n}</button>
              ))}
            </span>
          </span>
        </div>
        <div className="tile static">
          <span className="tile-icon" aria-hidden="true">🧠</span>
          <span className="tile-body">
            <b>{t.modeTitles.memory}</b>
            <small>{hasRep ? t.memoryText : t.needRepertoire}</small>
            <span className="row gap">
              {SIZES.map((n) => (
                <button key={n} className="btn small" disabled={!hasRep} onClick={() => navigate(`train/memory?n=${n}`)} data-testid={`memory-${n}`}>{n}</button>
              ))}
            </span>
          </span>
        </div>
        <button className={`tile ${pickRandom ? 'selected' : ''}`} onClick={() => setPickRandom(!pickRandom)} aria-pressed={pickRandom} data-testid="mode-random">
          <span className="tile-icon" aria-hidden="true">🎲</span>
          <span className="tile-body">
            <b>{t.modeTitles.random}</b>
            <small>{pickRandom ? t.randomPickBelow : t.randomText}</small>
          </span>
        </button>
      </div>

      <h2 className="section-title">{pickRandom ? t.randomChoose : t.chooseFromRepertoire}</h2>
      <div className="opening-grid">
        {list.map((o) => {
          const st = openingStats(idx, o, cards);
          return (
            <div key={o.id} className="card opening-card">
              <div className="row gap between">
                <h3 className="ellipsis">{openingName(o, lang)}</h3>
                <SideBadge side={o.side} />
              </div>
              <div className="meta small muted">
                <span>{t.statLines}: <b>{st.lines}</b></span>
                <span>{t.statLearned}: <b>{st.learned}/{st.positions}</b></span>
                {st.due > 0 && <span className="due">{t.statDue}: <b>{st.due}</b></span>}
              </div>
              <div className="row gap wrap">
                <button className="btn primary" onClick={() => navigate(`train/setup?src=rep&o=${o.id}${pickRandom ? '&mode=random' : ''}`)}>{t.chooseBtn}</button>
                {!pickRandom && st.weak > 0 && <button className="btn" onClick={() => navigate(`train/mistakes?o=${o.id}`)}>{t.mistakesShort(st.weak)}</button>}
              </div>
            </div>
          );
        })}
        {!list.length && (
          <div className="card center-card">
            <p className="muted">{t.repertoireEmpty}</p>
            <button className="btn primary" onClick={() => navigate('library')}>{t.addFromLibrary}</button>
          </div>
        )}
      </div>

      <h2 className="section-title">{t.fromLibrary}</h2>
      <p className="muted small">{t.fromLibraryNote}</p>
      <div className="row gap wrap">
        {lib &&
          recent.slice(0, 6).map((id) => {
            const g = lib.groupById.get(id);
            if (!g) return null;
            return (
              <button key={id} className="chip" onClick={() => navigate(`train/setup?src=lib&g=${id}${pickRandom ? '&mode=random' : ''}`)}>
                {groupTitle(g, lang)}
              </button>
            );
          })}
        <button className="btn" onClick={() => navigate('library')}>{t.openLibrary}</button>
      </div>
    </div>
  );
}
