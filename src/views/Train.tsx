import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Board, { type BoardMove } from '../components/Board';
import MoveList from '../components/MoveList';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { addHistory, getState, gradePosition, useStore, type TrainMode } from '../lib/store';
import type { Grade } from '../lib/srs';
import { chooseOpponentMove, countRelevant, matchUserMove, subtreeWeights, todayCounts, type Focus } from '../lib/training';
import { turnOf, type Opening, type Side } from '../lib/tree';
import { uid } from '../lib/tree';
import { matchesQuery, nodeComment, openingDesc, openingName, useLang, useT, type Dict } from '../i18n';

/** Letter of the moving piece (SAN), P for pawns, O for castling. */
function pieceLetter(san: string): keyof Dict['pieces'] {
  const c = san[0];
  return c === 'N' || c === 'B' || c === 'R' || c === 'Q' || c === 'K' || c === 'O' ? c : 'P';
}

interface Stats {
  total: number;
  correct: number;
  hints: number;
  mistakes: number;
}
const zero = (): Stats => ({ total: 0, correct: 0, hints: 0, mistakes: 0 });

/** Feedback is stored as data and turned into text at render time, so switching language updates it at once. */
type Msg =
  | { k: 'none' }
  | { k: 'yourMove'; n: number; opp?: string }
  | { k: 'opponent'; san: string }
  | { k: 'opponentStarts' }
  | { k: 'wrong'; again: boolean }
  | { k: 'correct'; good: boolean; san: string; alts: string[] }
  | { k: 'hint'; pieces: (keyof Dict['pieces'])[] }
  | { k: 'reveal'; sans: string[] }
  | { k: 'done'; perfect: boolean };

type Feedback = { kind: 'info' | 'ok' | 'error' | 'hint' | 'done'; msg: Msg; commentNode?: string };

function msgText(t: Dict, m: Msg): string {
  switch (m.k) {
    case 'none':
      return '';
    case 'yourMove':
      return (m.opp ? t.opponentMoved(m.opp) + ' ' : '') + t.yourMove(m.n);
    case 'opponent':
      return t.opponentMoved(m.san);
    case 'opponentStarts':
      return t.opponentStarts;
    case 'wrong':
      return m.again ? t.wrongAgain : t.wrongMove;
    case 'correct':
      return t.correct(m.good, m.san, m.alts);
    case 'hint':
      return t.hintText(m.pieces.map((p) => t.pieces[p]).join(` ${t.or} `));
    case 'reveal':
      return t.revealText(m.sans.join(` ${t.or} `));
    case 'done':
      return m.perfect ? t.lineDonePerfect : t.lineDone;
  }
}

interface Session {
  openingId: string | null;
  side: Side;
  nodeId: string;
  path: string[];
  phase: 'user' | 'opponent' | 'done' | 'empty';
  wrong: number;
  hinted: boolean;
  revealed: boolean;
  feedback: Feedback;
  line: Stats;
  total: Stats & { lines: number };
  marks: Record<string, 'ok' | 'hint' | 'fail'>;
  hintSquares: string[];
  arrows: { startSquare: string; endSquare: string; color: string }[];
  errorSquare: string | null;
  lastMove: [string, string] | null;
  earlyEnd: boolean;
}

interface Props {
  mode: TrainMode;
  openingId?: string;
  side?: Side;
}


export default function Train({ mode, openingId, side }: Props) {
  const openings = useStore((s) => s.openings);
  const settings = useStore((s) => s.settings);
  const t = useT();
  const lang = useLang();
  const [, force] = useReducer((x: number) => x + 1, 0);
  const timers = useRef<number[]>([]);
  const focus: Focus = mode === 'today' ? 'due' : mode === 'mistakes' ? 'weak' : 'all';

  const S = useRef<Session>({
    openingId: null,
    side: side ?? 'w',
    nodeId: '',
    path: [],
    phase: 'empty',
    wrong: 0,
    hinted: false,
    revealed: false,
    feedback: { kind: 'info', msg: { k: 'none' } },
    line: zero(),
    total: { ...zero(), lines: 0 },
    marks: {},
    hintSquares: [],
    arrows: [],
    errorSquare: null,
    lastMove: null,
    earlyEnd: false,
  });
  const s = S.current;

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** opening with the trainee's side applied */
  const eff = (id: string | null): Opening | null => {
    if (!id) return null;
    const o = getState().openings[id];
    if (!o) return null;
    const sd = mode === 'opening' ? s.side : o.side;
    return sd === o.side ? o : { ...o, side: sd };
  };

  const pickOpening = (): string | null => {
    const all = getState().openings;
    if (mode === 'opening') return openingId && all[openingId] ? openingId : null;
    const cards = getState().cards;
    let candidates = Object.values(all);
    if (openingId) candidates = candidates.filter((o) => o.id === openingId);
    const scored = candidates.map((o) => ({ o, n: countRelevant(o, cards, focus) })).filter((x) => x.n > 0);
    if (!scored.length) return null;
    // prefer to switch opening between lines when possible
    const others = scored.length > 1 ? scored.filter((x) => x.o.id !== s.openingId) : scored;
    others.sort((a, b) => b.n - a.n);
    return others[Math.floor(Math.random() * Math.min(2, others.length))].o.id;
  };

  const finish = (early = false) => {
    s.phase = 'done';
    s.earlyEnd = early;
    s.hintSquares = [];
    s.arrows = [];
    const o = eff(s.openingId)!;
    if (s.line.total > 0) {
      addHistory({
        id: uid('h'),
        date: Date.now(),
        openingId: o.id,
        openingName: o.name,
        mode,
        ...s.line,
      });
    }
    s.total.lines += 1;
    const perfect = s.line.total > 0 && s.line.correct === s.line.total;
    s.feedback = { kind: 'done', msg: { k: 'done', perfect } };
    playSound('success', settings.sound);
    force();
  };

  const arrive = () => {
    const o = eff(s.openingId)!;
    const node = o.nodes[s.nodeId];
    if (!node.children.length) return finish();
    if (focus !== 'all') {
      const w = subtreeWeights(o, getState().cards, focus)[s.nodeId] ?? 0;
      if (w === 0) return finish(true);
    }
    if (turnOf(node.fen) === o.side) {
      s.phase = 'user';
      s.wrong = 0;
      s.hinted = false;
      s.revealed = false;
      s.hintSquares = [];
      s.arrows = [];
      const n = node.children.length;
      const prev = s.feedback;
      s.feedback =
        prev.kind === 'info' && prev.msg.k === 'opponent'
          ? { kind: 'info', msg: { k: 'yourMove', n, opp: prev.msg.san }, commentNode: prev.commentNode }
          : { kind: 'info', msg: { k: 'yourMove', n }, commentNode: node.id };
      force();
    } else {
      s.phase = 'opponent';
      force();
      later(opponentMove, settings.animations ? 450 : 150);
    }
  };

  const opponentMove = () => {
    if (s.phase !== 'opponent') return;
    const o = eff(s.openingId)!;
    const next = chooseOpponentMove(o, s.nodeId, getState().cards, focus);
    if (!next) return finish();
    const n = o.nodes[next];
    s.nodeId = next;
    s.path = [...s.path, next];
    s.lastMove = [n.uci.slice(0, 2), n.uci.slice(2, 4)];
    playSound(n.san.includes('x') ? 'capture' : 'move', settings.sound);
    s.feedback = { kind: 'info', msg: { k: 'opponent', san: n.san }, commentNode: next };
    arrive();
  };

  const startLine = (id?: string | null) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const oid = id ?? pickOpening();
    s.openingId = oid;
    s.line = zero();
    s.marks = {};
    s.lastMove = null;
    s.errorSquare = null;
    s.hintSquares = [];
    s.arrows = [];
    s.earlyEnd = false;
    const o = eff(oid);
    if (!o) {
      s.phase = 'empty';
      force();
      return;
    }
    s.nodeId = o.rootId;
    s.path = [o.rootId];
    s.feedback = { kind: 'info', msg: o.side === turnOf(o.nodes[o.rootId].fen) ? { k: 'none' } : { k: 'opponentStarts' } };
    arrive();
  };

  // start / restart when mode, opening or side changes
  useEffect(() => {
    s.side = side ?? (openingId ? getState().openings[openingId]?.side : 'w') ?? 'w';
    s.total = { ...zero(), lines: 0 };
    s.openingId = null;
    startLine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, openingId, side]);

  const onMove = (m: BoardMove): boolean => {
    if (s.phase !== 'user') return false;
    const o = eff(s.openingId)!;
    const match = matchUserMove(o, s.nodeId, m.from, m.to, m.promotion);
    if (!match) {
      s.wrong += 1;
      s.line.mistakes += 1;
      s.total.mistakes += 1;
      s.errorSquare = m.to;
      s.feedback = { kind: 'error', msg: { k: 'wrong', again: s.wrong >= 2 } };
      playSound('error', settings.sound);
      force();
      later(() => {
        s.errorSquare = null;
        force();
      }, 700);
      return false;
    }
    const grade: Grade = s.wrong > 0 || s.revealed ? 'fail' : s.hinted ? 'hint' : 'good';
    gradePosition(o.id, s.nodeId, grade);
    s.line.total += 1;
    s.total.total += 1;
    if (grade === 'good') {
      s.line.correct += 1;
      s.total.correct += 1;
    }
    if (s.hinted && !s.revealed) {
      s.line.hints += 1;
      s.total.hints += 1;
    }
    const n = o.nodes[match];
    s.marks = { ...s.marks, [match]: grade === 'good' ? 'ok' : grade };
    const alts = o.nodes[s.nodeId].children.filter((c) => c !== match).map((c) => o.nodes[c].san);
    s.nodeId = match;
    s.path = [...s.path, match];
    s.lastMove = [m.from, m.to];
    s.hintSquares = [];
    s.arrows = [];
    s.errorSquare = null;
    playSound(n.san.includes('x') ? 'capture' : 'move', settings.sound);
    s.feedback = { kind: 'ok', msg: { k: 'correct', good: grade === 'good', san: n.san, alts }, commentNode: match };
    s.phase = 'opponent';
    force();
    later(arrive, 50);
    return true;
  };

  const hint = () => {
    if (s.phase !== 'user') return;
    const o = eff(s.openingId)!;
    const kids = o.nodes[s.nodeId].children.map((c) => o.nodes[c]);
    s.hinted = true;
    s.hintSquares = [...new Set(kids.map((k) => k.uci.slice(0, 2)))];
    const pieces = [...new Set(kids.map((k) => pieceLetter(k.san)))];
    s.feedback = { kind: 'hint', msg: { k: 'hint', pieces } };
    force();
  };

  const reveal = () => {
    if (s.phase !== 'user') return;
    const o = eff(s.openingId)!;
    const kids = o.nodes[s.nodeId].children.map((c) => o.nodes[c]);
    s.revealed = true;
    s.hinted = true;
    s.arrows = kids.map((k, i) => ({ startSquare: k.uci.slice(0, 2), endSquare: k.uci.slice(2, 4), color: i === 0 ? 'rgba(40,170,90,0.85)' : 'rgba(40,130,220,0.8)' }));
    s.hintSquares = [];
    s.feedback = { kind: 'hint', msg: { k: 'reveal', sans: kids.map((k) => k.san) } };
    force();
  };

  const opening = s.openingId ? openings[s.openingId] : null;
  const effOpening = useMemo(() => eff(s.openingId), [s.openingId, openings, s.side]); // eslint-disable-line react-hooks/exhaustive-deps
  const node = effOpening?.nodes[s.nodeId];
  const fen = node?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const trainSide = effOpening?.side ?? s.side;
  const remaining = mode !== 'opening' ? Object.values(openings).filter((o) => !openingId || o.id === openingId).reduce((a, o) => a + countRelevant(o, getState().cards, focus), 0) : 0;

  if (s.phase === 'empty') {
    return (
      <div className="page narrow">
        <div className="card center-card">
          <div className="big-emoji">{mode === 'mistakes' ? '🎯' : '✅'}</div>
          <h2>{mode === 'opening' ? t.emptyOpeningTitle : mode === 'mistakes' ? t.emptyMistakesTitle : t.emptyTodayTitle}</h2>
          <p className="muted">{mode === 'opening' ? t.emptyOpeningText : mode === 'mistakes' ? t.emptyMistakesText : t.emptyTodayText}</p>
          {s.total.lines > 0 && <SessionSummary total={s.total} />}
          <div className="row gap center wrap">
            <button className="btn primary" onClick={() => navigate('train')}>{t.chooseOpening}</button>
            <button className="btn" onClick={() => navigate('')}>{t.toHome}</button>
          </div>
        </div>
      </div>
    );
  }

  const acc = s.line.total ? Math.round((s.line.correct / s.line.total) * 100) : 0;
  const title = opening ? openingName(opening, lang) : '';
  const feedbackText = s.phase === 'opponent' && s.feedback.kind !== 'ok' ? t.opponentThinking : msgText(t, s.feedback.msg) || t.yourMove(1);
  const comment = opening && s.feedback.commentNode ? nodeComment(opening, s.feedback.commentNode, lang) : undefined;

  return (
    <div className="layout">
      <section className="board-col">
        <div className="board-head">
          <span className={`side-dot ${trainSide}`} />
          <strong className="ellipsis">{title}</strong>
          <span className="muted small nowrap">· {trainSide === 'w' ? t.forWhiteLower : t.forBlackLower}</span>
        </div>
        <Board
          id="train-board"
          fen={fen}
          orientation={trainSide === 'w' ? 'white' : 'black'}
          movable={s.phase === 'user' ? trainSide : 'none'}
          onMove={onMove}
          lastMove={s.lastMove}
          arrows={s.arrows}
          hintSquares={s.hintSquares}
          errorSquare={s.errorSquare}
        />
      </section>
      <section className="panel-col">
        <div className="panel train">
          <div className="panel-title">
            <div>
              <div className="eyebrow">{t.modeTitles[mode]}</div>
              <h2 className="ellipsis">{title}</h2>
            </div>
            <span className={`badge side-${trainSide}`}>{trainSide === 'w' ? t.forWhite : t.forBlack}</span>
          </div>

          <div className={`feedback fb-${s.feedback.kind}`} role="status" aria-live="polite" data-testid="feedback">
            <div>{feedbackText}</div>
            {comment && <div className="fb-comment">💬 {comment}</div>}
          </div>

          {s.phase === 'done' ? (
            <div className="result">
              <div className="result-stats">
                <Stat label={t.accuracy} value={`${acc}%`} />
                <Stat label={t.correctFirst} value={`${s.line.correct}/${s.line.total}`} />
                <Stat label={t.mistakes} value={String(s.line.mistakes)} />
                <Stat label={t.hints} value={String(s.line.hints)} />
              </div>
              {s.earlyEnd && <p className="muted small">{t.earlyEnd}</p>}
              <div className="btn-grid">
                <button className="btn primary big" onClick={() => startLine()} autoFocus data-testid="next-line">
                  {t.nextLine}
                </button>
                <button className="btn big" onClick={() => startLine(s.openingId)}>{t.again}</button>
              </div>
            </div>
          ) : (
            <div className="btn-grid">
              <button className="btn big" onClick={hint} disabled={s.phase !== 'user'} data-testid="hint">{t.hintBtn}</button>
              <button className="btn big" onClick={reveal} disabled={s.phase !== 'user'} data-testid="reveal">{t.revealBtn}</button>
            </div>
          )}

          <div className="section-label">{t.movesLabel}</div>
          {effOpening && <MoveList opening={effOpening} path={s.path} current={s.nodeId} marks={s.marks} />}

          <SessionSummary total={s.total} remaining={mode !== 'opening' ? remaining : undefined} />

          <div className="row gap wrap">
            <button className="btn ghost" onClick={() => startLine(s.openingId)}>{t.restartLine}</button>
            {opening && (
              <button className="btn ghost" onClick={() => navigate(`study/${opening.id}`)}>{t.studyOpening}</button>
            )}
            <button className="btn ghost" onClick={() => navigate('train')}>{t.finish}</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function SessionSummary({ total, remaining }: { total: Stats & { lines: number }; remaining?: number }) {
  const t = useT();
  if (!total.lines && remaining === undefined) return null;
  const acc = total.total ? Math.round((total.correct / total.total) * 100) : null;
  return (
    <div className="session-summary">
      <span>{t.sessionLines}: <b>{total.lines}</b></span>
      <span>{t.sessionPositions}: <b>{total.total}</b></span>
      {acc !== null && <span>{t.accuracy}: <b>{acc}%</b></span>}
      {remaining !== undefined && <span>{t.sessionRemaining}: <b>{remaining}</b></span>}
    </div>
  );
}

export function TrainPicker() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState('');
  const [sides, setSides] = useState<Record<string, Side>>({});
  const list = Object.values(openings)
    .filter((o) => matchesQuery(o, q, lang))
    .sort((a, b) => openingName(a, lang).localeCompare(openingName(b, lang), t.locale));
  const today = todayCounts(Object.values(openings), cards);
  const weak = Object.values(openings).reduce((a, o) => a + countRelevant(o, cards, 'weak'), 0);

  return (
    <div className="page">
      <h1>{t.pickerTitle}</h1>
      <div className="mode-cards">
        <button className="mode-card accent" onClick={() => navigate('train/today')}>
          <span className="mode-icon">📅</span>
          <span>
            <b>{t.modeTitles.today}</b>
            <small>{t.todayText(today.due, today.fresh)}</small>
          </span>
        </button>
        <button className="mode-card" onClick={() => navigate('train/mistakes')} disabled={!weak}>
          <span className="mode-icon">🎯</span>
          <span>
            <b>{t.modeTitles.mistakes}</b>
            <small>{weak ? t.mistakesCount(weak) : t.noMistakesYet}</small>
          </span>
        </button>
      </div>

      <div className="row gap between wrap section-head">
        <h2>{t.pickerChoose}</h2>
        <input className="input search" placeholder={t.searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="opening-grid">
        {list.map((o) => {
          const side = sides[o.id] ?? o.side;
          const desc = openingDesc(o, lang);
          return (
            <div key={o.id} className="card opening-card">
              <div className="row between">
                <h3 className="ellipsis">{openingName(o, lang)}</h3>
              </div>
              {desc && <p className="muted small clamp2">{desc}</p>}
              <div className="row gap between wrap">
                <div className="segmented" role="group" aria-label={t.side}>
                  <button className={side === 'w' ? 'on' : ''} onClick={() => setSides({ ...sides, [o.id]: 'w' })}>{t.pieceWhite}</button>
                  <button className={side === 'b' ? 'on' : ''} onClick={() => setSides({ ...sides, [o.id]: 'b' })}>{t.pieceBlack}</button>
                </div>
                <button className="btn primary" onClick={() => navigate(`train/o/${o.id}?side=${side}`)}>{t.start}</button>
              </div>
            </div>
          );
        })}
        {!list.length && <p className="muted">{t.nothingFound}</p>}
      </div>
    </div>
  );
}
