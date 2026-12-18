import { useState } from 'react';
import { Progress, Stat } from '../components/ui';
import { repertoireTotals, repIndex, openingStats } from '../lib/repertoire';
import { LEARNED_STEP, LADDER } from '../lib/srs';
import { accuracyOf, buckets, streakDays, type Bucket } from '../lib/stats';
import { useStore } from '../lib/store';
import { openingName, useLang, useT } from '../i18n';

function AccuracyChart({ data, unit }: { data: Bucket[]; unit: 'day' | 'week' }) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 180;
  const pad = { l: 34, r: 8, t: 10, b: 24 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const bw = iw / data.length;
  const fmt = (ts: number) => new Date(ts).toLocaleDateString(t.locale, { day: 'numeric', month: 'short' });
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="chart" data-testid="accuracy-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.chartTitle(unit)} onMouseLeave={() => setHover(null)}>
        {[0, 50, 100].map((v) => {
          const y = pad.t + ih - (v / 100) * ih;
          return (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} className="grid" />
              <text x={pad.l - 6} y={y + 4} className="axis" textAnchor="end">{v}%</text>
            </g>
          );
        })}
        {data.map((b, i) => {
          const x = pad.l + i * bw;
          const barW = Math.max(4, Math.min(28, bw - 6));
          const bh = b.accuracy === null ? 0 : Math.max(2, (b.accuracy / 100) * ih);
          const y = pad.t + ih - bh;
          const showLabel = data.length <= 14 || i % Math.ceil(data.length / 7) === 0 || i === data.length - 1;
          return (
            <g key={b.key} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={b.total ? 0 : -1}>
              <rect x={x} y={pad.t} width={bw} height={ih} fill="transparent" />
              {b.accuracy !== null && (
                <path
                  className={`bar ${hover === i ? 'hover' : ''}`}
                  d={`M${x + (bw - barW) / 2},${pad.t + ih} V${y + Math.min(4, bh)} q0,-4 4,-4 H${x + (bw + barW) / 2 - 4} q4,0 4,4 V${pad.t + ih} Z`}
                />
              )}
              {showLabel && (
                <text x={x + bw / 2} y={H - 6} className="axis" textAnchor="middle">{fmt(b.start)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="chart-tip small" aria-live="polite">
        {h ? (
          h.total ? t.chartTip(fmt(h.start), h.accuracy ?? 0, h.total, h.mistakes) : t.chartTipEmpty(fmt(h.start))
        ) : (
          <span className="muted">{t.chartHelp}</span>
        )}
      </div>
    </div>
  );
}

export default function Stats() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const history = useStore((s) => s.history);
  const t = useT();
  const lang = useLang();
  const [unit, setUnit] = useState<'day' | 'week'>('day');
  const [showAll, setShowAll] = useState(false);

  const idx = repIndex(openings);
  const totals = repertoireTotals(idx, cards);
  const accuracy = accuracyOf(history);
  const streak = streakDays(history);
  const mistakes = history.reduce((a, h) => a + h.mistakes, 0);
  const hints = history.reduce((a, h) => a + h.hints, 0);
  const lines = Object.values(openings).reduce((a, o) => {
    const st = openingStats(idx, o, cards);
    return { total: a.total + st.lines, learned: a.learned + st.linesLearned };
  }, { total: 0, learned: 0 });
  const data = buckets(history, unit, unit === 'day' ? 14 : 12);
  const shown = showAll ? history.slice(0, 200) : history.slice(0, 15);

  return (
    <div className="page">
      <h1>{t.statsTitle}</h1>
      <p className="muted small">{t.statsNote}</p>

      <div className="stat-grid">
        <Stat label={t.statSessions} value={history.length} />
        <Stat label={t.accuracy} value={accuracy === null ? '—' : `${accuracy}%`} hint={t.accuracyHint} />
        <Stat label={t.streakLabel} value={streak} hint={t.streakHint} />
        <Stat label={t.statRepPositions} value={totals.positions} />
        <Stat label={t.statLearnedPositions} value={totals.learned} />
        <Stat label={t.statLearnedLines} value={`${lines.learned}/${lines.total}`} />
        <Stat label={t.statDue} value={totals.due} />
        <Stat label={t.mistakes} value={mistakes} />
        <Stat label={t.hints} value={hints} />
      </div>

      <div className="card">
        <p className="small"><b>{t.learnedCriterionTitle}</b> {t.learnedCriterion(LADDER.slice(0, LEARNED_STEP).join(' → '), LADDER[LEARNED_STEP - 1])}</p>
        <p className="small muted">{t.srsExplain(LADDER.join(', '))}</p>
      </div>

      <div className="card">
        <div className="row between wrap gap">
          <h2>{t.chartTitle(unit)}</h2>
          <div className="segmented">
            <button className={unit === 'day' ? 'on' : ''} onClick={() => setUnit('day')}>{t.byDay}</button>
            <button className={unit === 'week' ? 'on' : ''} onClick={() => setUnit('week')}>{t.byWeek}</button>
          </div>
        </div>
        {history.length ? <AccuracyChart data={data} unit={unit} /> : <p className="muted">{t.historyEmpty}</p>}
      </div>

      <div className="card">
        <h2>{t.sideProgress}</h2>
        {(['w', 'b'] as const).map((side) => {
          const b = totals.bySide[side];
          return (
            <div key={side} className="side-progress">
              <div className="row between small">
                <span>{side === 'w' ? t.white : t.black}</span>
                <span className="muted">{t.learnedOf(b.learned, b.positions)} · {t.statDue}: {b.due}</span>
              </div>
              <Progress value={b.positions ? b.learned / b.positions : 0} label={t.learnedOf(b.learned, b.positions)} />
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>{t.historyTitle}</h2>
        {history.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t.colDate}</th>
                  <th>{t.colMode}</th>
                  <th>{t.colOpening}</th>
                  <th className="num">{t.movesMade}</th>
                  <th className="num">{t.mistakes}</th>
                  <th className="num">{t.hints}</th>
                  <th className="num">{t.accuracy}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((h) => {
                  const o = h.openingId ? openings[h.openingId] : undefined;
                  return (
                    <tr key={h.id}>
                      <td className="nowrap">{new Date(h.date).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                      <td>{t.modeTitles[h.mode]}{h.source === 'lib' ? ` · ${t.fromLibraryShort}` : ''}</td>
                      <td className="ellipsis">{o ? openingName(o, lang) : h.openingName ?? '—'}</td>
                      <td className="num">{h.total}</td>
                      <td className="num">{h.mistakes}</td>
                      <td className="num">{h.hints}</td>
                      <td className="num">{h.total ? `${Math.round((h.correct / h.total) * 100)}%` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{t.historyEmpty}</p>
        )}
        {history.length > shown.length && <button className="btn ghost" onClick={() => setShowAll(true)}>{t.showMore(history.length - shown.length)}</button>}
      </div>
    </div>
  );
}
