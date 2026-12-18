import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Board, { type BoardMove } from '../components/Board';
import MoveList from '../components/MoveList';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { addHistory, getState, gradePosition, useStore, type TrainMode } from '../lib/store';
import type { Grade } from '../lib/srs';
import { chooseOpponentMove, countRelevant, matchUserMove, subtreeWeights, todayLabel, type Focus } from '../lib/training';
import { turnOf, type Opening, type Side } from '../lib/tree';
import { uid } from '../lib/tree';

const PIECE_NAMES: Record<string, string> = { N: 'конь', B: 'слон', R: 'ладья', Q: 'ферзь', K: 'король', O: 'король (рокировка)' };
function pieceName(san: string) {
  return PIECE_NAMES[san[0]] ?? 'пешка';
}

interface Stats {
  total: number;
  correct: number;
  hints: number;
  mistakes: number;
}
const zero = (): Stats => ({ total: 0, correct: 0, hints: 0, mistakes: 0 });

type Feedback = { kind: 'info' | 'ok' | 'error' | 'hint' | 'done'; text: string; comment?: string };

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

const MODE_TITLES: Record<TrainMode, string> = {
  opening: 'Тренировка',
  today: 'Тренировка на сегодня',
  mistakes: 'Повторить ошибки',
};

export default function Train({ mode, openingId, side }: Props) {
  const openings = useStore((s) => s.openings);
  const settings = useStore((s) => s.settings);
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
    feedback: { kind: 'info', text: '' },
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
    s.feedback = {
      kind: 'done',
      text: perfect ? 'Безупречно! Вариант пройден без ошибок.' : 'Вариант завершён.',
    };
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
      const base = n > 1 ? `Ваш ход. Здесь ${n} ${n < 5 ? 'правильных продолжения' : 'правильных продолжений'} — найдите любое.` : 'Ваш ход. Найдите продолжение варианта.';
      s.feedback =
        s.feedback.kind === 'info' && s.feedback.text.startsWith('Соперник:')
          ? { ...s.feedback, text: s.feedback.text + ' ' + base }
          : { kind: 'info', text: base, comment: node.comment };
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
    s.feedback = { kind: 'info', text: `Соперник: ${n.san}.`, comment: n.comment };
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
    s.feedback = { kind: 'info', text: o.side === turnOf(o.nodes[o.rootId].fen) ? '' : 'Соперник начинает…' };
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
      s.feedback = {
        kind: 'error',
        text: s.wrong >= 2 ? 'Снова не тот ход. Воспользуйтесь подсказкой или попробуйте ещё раз.' : 'Это не тот ход по вашему варианту. Попробуйте ещё раз.',
      };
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
    s.feedback = {
      kind: 'ok',
      text: `${grade === 'good' ? 'Верно!' : 'Правильно.'} ${n.san}${alts.length ? ` (также по варианту: ${alts.join(', ')})` : ''}.`,
      comment: n.comment,
    };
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
    const names = [...new Set(kids.map((k) => pieceName(k.san)))];
    s.feedback = { kind: 'hint', text: `Подсказка: ходит ${names.join(' или ')} (фигура подсвечена).` };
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
    s.feedback = { kind: 'hint', text: `Правильный ход: ${kids.map((k) => k.san).join(' или ')}. Сделайте его на доске.` };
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
          <h2>{mode === 'opening' ? 'Дебют не найден' : mode === 'mistakes' ? 'Ошибок для повторения нет' : 'На сегодня всё повторено!'}</h2>
          <p className="muted">
            {mode === 'opening'
              ? 'Выберите дебют в библиотеке.'
              : mode === 'mistakes'
                ? 'Позиции, в которых вы ошибались, появятся здесь.'
                : 'Возвращайтесь позже — приложение напомнит, какие позиции пора повторить.'}
          </p>
          {s.total.lines > 0 && <SessionSummary total={s.total} />}
          <div className="row gap center">
            <button className="btn primary" onClick={() => navigate('train')}>Выбрать дебют</button>
            <button className="btn" onClick={() => navigate('')}>На главную</button>
          </div>
        </div>
      </div>
    );
  }

  const acc = s.line.total ? Math.round((s.line.correct / s.line.total) * 100) : 0;

  return (
    <div className="layout">
      <section className="board-col">
        <div className="board-head">
          <span className={`side-dot ${trainSide}`} />
          <strong className="ellipsis">{opening?.name}</strong>
          <span className="muted small nowrap">· {trainSide === 'w' ? 'за белых' : 'за чёрных'}</span>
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
              <div className="eyebrow">{MODE_TITLES[mode]}</div>
              <h2 className="ellipsis">{opening?.name}</h2>
            </div>
            <span className={`badge side-${trainSide}`}>{trainSide === 'w' ? 'За белых' : 'За чёрных'}</span>
          </div>

          <div className={`feedback fb-${s.feedback.kind}`} role="status" aria-live="polite">
            <div>{s.phase === 'opponent' && s.feedback.kind !== 'ok' ? 'Соперник думает…' : s.feedback.text || 'Ваш ход.'}</div>
            {s.feedback.comment && <div className="fb-comment">💬 {s.feedback.comment}</div>}
          </div>

          {s.phase === 'done' ? (
            <div className="result">
              <div className="result-stats">
                <Stat label="Точность" value={`${acc}%`} />
                <Stat label="Верно с первого раза" value={`${s.line.correct}/${s.line.total}`} />
                <Stat label="Ошибки" value={String(s.line.mistakes)} />
                <Stat label="Подсказки" value={String(s.line.hints)} />
              </div>
              {s.earlyEnd && <p className="muted small">Остальная часть варианта у вас уже выучена.</p>}
              <div className="btn-grid">
                <button className="btn primary big" onClick={() => startLine()} autoFocus>
                  Следующий вариант →
                </button>
                <button className="btn big" onClick={() => startLine(s.openingId)}>Ещё раз</button>
              </div>
            </div>
          ) : (
            <div className="btn-grid">
              <button className="btn big" onClick={hint} disabled={s.phase !== 'user'}>💡 Подсказка</button>
              <button className="btn big" onClick={reveal} disabled={s.phase !== 'user'}>👁 Показать ход</button>
            </div>
          )}

          <div className="section-label">Ходы</div>
          {effOpening && <MoveList opening={effOpening} path={s.path} current={s.nodeId} marks={s.marks} />}

          <SessionSummary total={s.total} remaining={mode !== 'opening' ? remaining : undefined} />

          <div className="row gap wrap">
            <button className="btn ghost" onClick={() => startLine(s.openingId)}>↺ Начать вариант заново</button>
            {opening && (
              <button className="btn ghost" onClick={() => navigate(`study/${opening.id}`)}>📖 Изучать дебют</button>
            )}
            <button className="btn ghost" onClick={() => navigate('train')}>✕ Завершить</button>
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
  if (!total.lines && remaining === undefined) return null;
  const acc = total.total ? Math.round((total.correct / total.total) * 100) : null;
  return (
    <div className="session-summary">
      <span>Вариантов: <b>{total.lines}</b></span>
      <span>Позиций: <b>{total.total}</b></span>
      {acc !== null && <span>Точность: <b>{acc}%</b></span>}
      {remaining !== undefined && <span>Осталось: <b>{remaining}</b></span>}
    </div>
  );
}

export function TrainPicker() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const [q, setQ] = useState('');
  const [sides, setSides] = useState<Record<string, Side>>({});
  const list = Object.values(openings)
    .filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const today = todayLabel(Object.values(openings), cards);
  const weak = Object.values(openings).reduce((a, o) => a + countRelevant(o, cards, 'weak'), 0);

  return (
    <div className="page">
      <h1>Тренировка</h1>
      <div className="mode-cards">
        <button className="mode-card accent" onClick={() => navigate('train/today')}>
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

      <div className="row gap between wrap section-head">
        <h2>Выберите дебют и сторону</h2>
        <input className="input search" placeholder="Поиск по названию…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="opening-grid">
        {list.map((o) => {
          const side = sides[o.id] ?? o.side;
          return (
            <div key={o.id} className="card opening-card">
              <div className="row between">
                <h3 className="ellipsis">{o.name}</h3>
              </div>
              {o.description && <p className="muted small clamp2">{o.description}</p>}
              <div className="row gap between wrap">
                <div className="segmented" role="group" aria-label="Сторона">
                  <button className={side === 'w' ? 'on' : ''} onClick={() => setSides({ ...sides, [o.id]: 'w' })}>♔ Белые</button>
                  <button className={side === 'b' ? 'on' : ''} onClick={() => setSides({ ...sides, [o.id]: 'b' })}>♚ Чёрные</button>
                </div>
                <button className="btn primary" onClick={() => navigate(`train/o/${o.id}?side=${side}`)}>Начать</button>
              </div>
            </div>
          );
        })}
        {!list.length && <p className="muted">Ничего не найдено.</p>}
      </div>
    </div>
  );
}
