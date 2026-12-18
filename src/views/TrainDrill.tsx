import { Chess } from 'chess.js';
import { useEffect, useReducer, useRef } from 'react';
import Board, { type BoardMove } from '../components/Board';
import { Empty, SideBadge } from '../components/ui';
import { mistakesQueue, newLeftToday, quickQueue, repIndex, todayQueue, type QueueItem, type RepPosition } from '../lib/repertoire';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { getState, gradePosition, setLastTraining, useStore, type TrainMode } from '../lib/store';
import { gradeOf, pathText, type HintStage } from '../lib/trainer';
import type { Opening } from '../lib/tree';
import { nodeComment, openingName, useLang, useT } from '../i18n';
import { msgText, saveRecord, SessionSummary, setPendingRepeat, takePendingRepeat, zeroTally, type FbKind, type Msg, type PieceKey, type RepeatItem, type Tally } from './trainShared';

export type DrillMode = 'today' | 'mistakes' | 'quick' | 'memory' | 'repeat';

interface S {
  queue: QueueItem[];
  i: number;
  requeued: Set<string>;
  phase: 'ask' | 'answered' | 'summary';
  mistakesHere: number;
  hintStage: HintStage;
  fb: { kind: FbKind; msg: Msg; comment?: { o: Opening; n: string } };
  tally: Tally;
  recorded: boolean;
  repeat: RepeatItem[];
  hintSquares: string[];
  targetSquares: string[];
  arrows: { startSquare: string; endSquare: string; color: string }[];
  errorSquare: string | null;
  fenAfter: string | null;
  lastMove: [string, string] | null;
}

function buildQueue(mode: DrillMode, query: URLSearchParams): QueueItem[] {
  const st = getState();
  const idx = repIndex(st.openings);
  const n = Math.max(1, Math.min(50, Number(query.get('n')) || 10));
  const only = query.get('o') ? [query.get('o')!] : undefined;
  switch (mode) {
    case 'today':
      return todayQueue(idx, st.cards, newLeftToday(st.cards, st.settings.newPerDay));
    case 'mistakes':
      return mistakesQueue(idx, st.cards, only);
    case 'quick':
    case 'memory':
      return quickQueue(idx, st.cards, n, Math.random, only);
    case 'repeat':
      return takePendingRepeat();
  }
}

export default function TrainDrill({ mode, query }: { mode: DrillMode; query: URLSearchParams }) {
  const openings = useStore((s) => s.openings);
  const settings = useStore((s) => s.settings);
  const t = useT();
  const lang = useLang();
  const [, force] = useReducer((x: number) => x + 1, 0);
  const timers = useRef<number[]>([]);
  const memory = mode === 'memory';
  const histMode: TrainMode = mode === 'repeat' ? 'mistakes' : mode;

  const S = useRef<S | null>(null);
  if (!S.current) {
    S.current = {
      queue: buildQueue(mode, query).filter((q) => repIndex(getState().openings).positions[q.side].has(q.key)),
      i: 0,
      requeued: new Set(),
      phase: 'ask',
      mistakesHere: 0,
      hintStage: 0,
      fb: { kind: 'info', msg: { k: 'none' } },
      tally: zeroTally(),
      recorded: false,
      repeat: [],
      hintSquares: [],
      targetSquares: [],
      arrows: [],
      errorSquare: null,
      fenAfter: null,
      lastMove: null,
    };
  }
  const s = S.current;

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const record = () => {
    if (s.recorded || (!s.tally.positions && !s.tally.mistakes)) return;
    s.recorded = true;
    saveRecord(histMode, 'rep', s.tally, {});
  };

  useEffect(() => {
    setLastTraining(`train/${mode}${query.toString() ? '?' + query.toString() : ''}`, t.modeTitles[histMode === 'mistakes' ? 'mistakes' : histMode]);
    return () => {
      timers.current.forEach(clearTimeout);
      record();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const idx = repIndex(openings);
  const item = s.queue[s.i];
  const pos: RepPosition | undefined = item ? idx.positions[item.side].get(item.key) : undefined;
  const ref = pos?.refs.find((r) => openings[r.o]?.nodes[r.n]);
  const o = ref ? openings[ref.o] : undefined;
  const node = o && ref ? o.nodes[ref.n] : undefined;

  const resetPosition = () => {
    s.phase = 'ask';
    s.mistakesHere = 0;
    s.hintStage = 0;
    s.hintSquares = [];
    s.targetSquares = [];
    s.arrows = [];
    s.errorSquare = null;
    s.fenAfter = null;
    s.lastMove = null;
    s.fb = { kind: 'info', msg: { k: 'none' } };
  };

  const next = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    s.i += 1;
    // skip positions that no longer exist in the repertoire
    while (s.i < s.queue.length && !repIndex(getState().openings).positions[s.queue[s.i].side].get(s.queue[s.i].key)) s.i += 1;
    resetPosition();
    if (s.i >= s.queue.length) {
      s.phase = 'summary';
      record();
    }
    force();
  };

  const onMove = (m: BoardMove): boolean => {
    if (s.phase !== 'ask' || !pos || !item) return false;
    const uci = m.from + m.to + (m.promotion ?? '');
    const hit = pos.moves.find((x) => x.uci === uci || (!m.promotion && x.uci.slice(0, 4) === uci));
    if (!hit) {
      s.mistakesHere += 1;
      s.tally.mistakes += 1;
      s.errorSquare = m.to;
      s.fb = { kind: 'error', msg: { k: 'wrong', again: s.mistakesHere >= 2 } };
      playSound('error', settings.sound);
      force();
      later(() => {
        s.errorSquare = null;
        force();
      }, 700);
      return false;
    }
    const grade = gradeOf(s.mistakesHere, s.hintStage);
    gradePosition(item.side, item.key, grade);
    s.tally.positions += 1;
    if (grade === 'good') s.tally.correct += 1;
    if (s.hintStage > 0) s.tally.hints += 1;
    const c = new Chess(pos.fen);
    c.move({ from: m.from, to: m.to, promotion: m.promotion });
    s.fenAfter = c.fen();
    s.lastMove = [m.from, m.to];
    s.hintSquares = [];
    s.targetSquares = [];
    s.arrows = [];
    s.phase = 'answered';
    playSound(hit.san.includes('x') ? 'capture' : 'move', settings.sound);
    const alts = pos.moves.filter((x) => x !== hit).map((x) => x.san);
    const child = hit.refs.find((r) => getState().openings[r.o]);
    s.fb = { kind: 'ok', msg: { k: 'correct', good: grade === 'good', san: hit.san, alts }, comment: child ? { o: getState().openings[child.o], n: child.n } : undefined };
    if (grade !== 'good') {
      if (!s.repeat.some((r) => r.key === item.key) && o && ref) s.repeat.push({ text: pathText(o, ref.n), side: item.side, key: item.key });
      // failed positions are asked once more at the end of the session
      const id = `${item.side}|${item.key}`;
      if (!s.requeued.has(id)) {
        s.requeued.add(id);
        s.queue = [...s.queue, item];
      }
    } else {
      later(next, settings.animations ? 1100 : 700);
    }
    force();
    return true;
  };

  const hint = (stage: HintStage) => {
    if (s.phase !== 'ask' || !pos) return;
    s.hintStage = Math.max(s.hintStage, stage) as HintStage;
    const from = [...new Set(pos.moves.map((x) => x.uci.slice(0, 2)))];
    const to = [...new Set(pos.moves.map((x) => x.uci.slice(2, 4)))];
    if (s.hintStage === 1) {
      s.hintSquares = from;
      const pieces = [...new Set(pos.moves.map((x) => (/^[NBRQK]/.test(x.san) ? x.san[0] : x.san.startsWith('O-O') ? 'O' : 'P')))] as PieceKey[];
      s.fb = { kind: 'hint', msg: { k: 'hint1', pieces } };
    } else if (s.hintStage === 2) {
      s.hintSquares = from;
      s.targetSquares = to;
      s.fb = { kind: 'hint', msg: { k: 'hint2', squares: to } };
    } else {
      if (memory && s.mistakesHere === 0) {
        // in the memory check a revealed answer counts as an error
        s.mistakesHere += 1;
        s.tally.mistakes += 1;
      }
      s.hintSquares = [];
      s.targetSquares = [];
      s.arrows = pos.moves.map((x, i) => ({ startSquare: x.uci.slice(0, 2), endSquare: x.uci.slice(2, 4), color: i === 0 ? 'rgba(40,170,90,0.85)' : 'rgba(40,130,220,0.8)' }));
      s.fb = { kind: 'hint', msg: { k: 'reveal', sans: pos.moves.map((x) => x.san), memory } };
    }
    force();
  };

  const title = t.modeTitles[histMode === 'mistakes' && mode === 'repeat' ? 'mistakes' : histMode];

  if (s.phase === 'summary' || !item || !pos) {
    if (!s.queue.length) {
      const empty =
        mode === 'today'
          ? { icon: '✅', title: t.emptyTodayTitle, text: t.emptyTodayText }
          : mode === 'mistakes' || mode === 'repeat'
            ? { icon: '🎯', title: t.emptyMistakesTitle, text: t.emptyMistakesText }
            : { icon: '♞', title: t.emptyRepertoireTitle, text: t.emptyRepertoireText };
      return (
        <div className="page narrow">
          <Empty icon={empty.icon} title={empty.title} text={empty.text}>
            <button className="btn primary" onClick={() => navigate('train')}>{t.toTrainingHub}</button>
            <button className="btn" onClick={() => navigate('library')}>{t.nav.library}</button>
          </Empty>
        </div>
      );
    }
    return (
      <div className="page narrow">
        <div className="card">
          <div className="eyebrow">{t.sessionDone}</div>
          <h1>{title}</h1>
          <SessionSummary
            tally={s.tally}
            repeat={s.repeat}
            onRepeat={() => {
              setPendingRepeat(s.repeat.filter((r) => r.key).map((r) => ({ side: r.side, key: r.key! })));
              navigate(`train/repeat?r=${Date.now()}`);
            }}
          >
            <button className="btn big ghost" onClick={() => navigate('train')}>{t.toTrainingHub}</button>
          </SessionSummary>
        </div>
      </div>
    );
  }

  const fen = s.fenAfter ?? pos.fen;
  const lastMove: [string, string] | null = s.lastMove ?? (node?.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : null);
  const ask: Msg = { k: 'drillAsk', n: pos.moves.length, memory };
  const fbMsg = s.fb.msg.k === 'none' ? ask : s.fb.msg;
  const comment = s.fb.comment ? nodeComment(s.fb.comment.o, s.fb.comment.n, lang) : undefined;
  const repeatedNow = s.queue.slice(0, s.i).some((q) => q.side === item.side && q.key === item.key);

  return (
    <div className="layout">
      <section className="board-col">
        <div className="board-head">
          <span className={`side-dot ${item.side}`} />
          <strong className="ellipsis">{o ? openingName(o, lang) : ''}</strong>
          <span className="muted small nowrap">· {s.i + 1}/{s.queue.length}</span>
        </div>
        <Board
          id="drill-board"
          fen={fen}
          orientation={item.side === 'w' ? 'white' : 'black'}
          movable={s.phase === 'ask' ? item.side : 'none'}
          onMove={onMove}
          onIllegal={() => {
            if (s.phase !== 'ask') return;
            s.fb = { kind: 'error', msg: { k: 'illegal' } };
            force();
          }}
          lastMove={lastMove}
          arrows={s.arrows}
          hintSquares={s.hintSquares}
          targetSquares={s.targetSquares}
          errorSquare={s.errorSquare}
        />
      </section>
      <section className="panel-col">
        <div className="panel train">
          <div className="panel-title">
            <div className="minw0">
              <div className="eyebrow">{title}</div>
              <h2 className="ellipsis">{o ? openingName(o, lang) : ''}</h2>
            </div>
            <SideBadge side={item.side} />
          </div>
          <div className="mono small muted drill-path" data-testid="drill-path">{o && ref ? pathText(o, ref.n) || t.treeStart : ''}</div>
          {repeatedNow && <div className="small muted">{msgText(t, { k: 'requeued' })}</div>}

          <div className={`feedback fb-${s.fb.kind}`} role="status" aria-live="polite" data-testid="feedback">
            <div>{msgText(t, fbMsg)}</div>
            {comment && <div className="fb-comment">💬 {comment}</div>}
          </div>

          {s.phase === 'answered' ? (
            <div className="btn-grid">
              <button className="btn primary big" onClick={next} autoFocus data-testid="drill-next">{t.nextPosition}</button>
              <button className="btn big ghost" onClick={() => { s.phase = 'summary'; record(); force(); }}>{t.finishTraining}</button>
            </div>
          ) : (
            <div className="btn-grid">
              {!memory && (
                <button className="btn big" onClick={() => hint(Math.min(2, s.hintStage + 1) as HintStage)} disabled={s.hintStage >= 2} data-testid="hint">
                  {s.hintStage === 0 ? t.hintBtn : t.hintMoreBtn}
                </button>
              )}
              <button className="btn big" onClick={() => hint(3)} data-testid="reveal">{memory ? t.revealMemoryBtn : t.revealBtn}</button>
            </div>
          )}

          <div className="session-summary">
            <span>{t.movesMade}: <b>{s.tally.positions}</b></span>
            <span>{t.mistakes}: <b>{s.tally.mistakes}</b></span>
            <span>{t.hints}: <b>{s.tally.hints}</b></span>
          </div>
          <div className="row gap wrap">
            {o && ref && <button className="btn ghost" onClick={() => navigate(`study/${o.id}?node=${ref.n}`)}>{t.openInRepertoire}</button>}
            <button className="btn ghost" onClick={() => { s.phase = 'summary'; record(); force(); }} data-testid="finish">{t.finishTraining}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
