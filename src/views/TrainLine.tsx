import { Chess } from 'chess.js';
import { useEffect, useReducer, useRef } from 'react';
import Board, { type BoardMove } from '../components/Board';
import MoveList from '../components/MoveList';
import { Empty, Loading, SideBadge } from '../components/ui';
import { cardId, keyOf, repIndex } from '../lib/repertoire';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { getState, gradePosition, setLastTraining, useStore, type TrainMode } from '../lib/store';
import {
  allowedChildren,
  checkUserMove,
  chooseOpponent,
  gradeOf,
  hintInfo,
  makeScope,
  needWeights,
  orderByFresh,
  pathText,
  scopeLeaves,
  unplayedUnder,
  type HintStage,
  type OpponentMode,
  type Scope,
} from '../lib/trainer';
import { turnOf, type Opening } from '../lib/tree';
import { nodeComment, useLang, useT } from '../i18n';
import { addTally, msgText, saveRecord, SessionSummary, setPendingRepeat, zeroTally, type FbKind, type Msg, type PieceKey, type RepeatItem, type Tally } from './trainShared';
import { useTrainTree } from './trainScope';

interface S {
  scope: Scope | null;
  nodeId: string;
  path: string[];
  phase: 'user' | 'opponent' | 'done' | 'summary';
  mistakesHere: number;
  hintStage: HintStage;
  fb: { kind: FbKind; msg: Msg; commentNode?: string };
  line: Tally;
  session: Tally;
  lines: number;
  recorded: boolean;
  repeat: RepeatItem[];
  marks: Record<string, 'ok' | 'hint' | 'fail'>;
  arrows: { startSquare: string; endSquare: string; color: string }[];
  hintSquares: string[];
  targetSquares: string[];
  errorSquare: string | null;
  lastMove: [string, string] | null;
  fenOverride: string | null;
  replay: string[] | null;
  endReason: 'end' | 'noUserMove' | 'transposition' | null;
  /** line ends already played in the current round of this session */
  played: Set<string>;
  /** number of lines in the scope */
  total: number;
  newRound: boolean;
}

export default function TrainLine({ query }: { query: URLSearchParams }) {
  const tt = useTrainTree(query);
  const settings = useStore((s) => s.settings);
  const t = useT();
  const lang = useLang();
  const [, force] = useReducer((x: number) => x + 1, 0);
  const timers = useRef<number[]>([]);
  const opp: OpponentMode = query.get('opp') === 'weak' && tt.source === 'rep' ? 'weak' : 'random';
  const mode: TrainMode = query.get('mode') === 'random' ? 'random' : 'line';
  const focus = query.get('node') ?? undefined;

  const S = useRef<S>({
    scope: null,
    nodeId: '',
    path: [],
    phase: 'opponent',
    mistakesHere: 0,
    hintStage: 0,
    fb: { kind: 'info', msg: { k: 'none' } },
    line: zeroTally(),
    session: zeroTally(),
    lines: 0,
    recorded: false,
    repeat: [],
    marks: {},
    arrows: [],
    hintSquares: [],
    targetSquares: [],
    errorSquare: null,
    lastMove: null,
    fenOverride: null,
    replay: null,
    endReason: null,
    played: new Set(),
    total: 0,
    newRound: false,
  });
  const s = S.current;

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const record = () => {
    if (s.recorded || !s.scope || (!s.line.positions && !s.line.mistakes)) return;
    s.recorded = true;
    saveRecord(mode, tt.source, s.line, { side: s.scope.side, openingId: tt.refId, openingName: tt.title });
  };

  // record the unfinished line when leaving the page
  useEffect(
    () => () => {
      clearTimers();
      record();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const repMovesAt = (nodeId: string) => {
    if (tt.source !== 'rep' || !s.scope) return undefined;
    const idx = repIndex(getState().openings);
    return idx.positions[s.scope.side].get(keyOf(idx, s.scope.opening.id, nodeId))?.moves;
  };

  const cardOf = (nodeId: string) => {
    if (tt.source !== 'rep' || !s.scope) return undefined;
    const idx = repIndex(getState().openings);
    return getState().cards[cardId(s.scope.side, keyOf(idx, s.scope.opening.id, nodeId))];
  };

  const endLine = (reason: S['endReason']) => {
    s.phase = 'done';
    s.endReason = reason;
    s.hintSquares = [];
    s.targetSquares = [];
    s.arrows = [];
    s.lines += 1;
    if (reason !== 'transposition' && s.scope && !allowedChildren(s.scope, s.nodeId).length) s.played.add(s.nodeId);
    s.session = addTally(s.session, s.line);
    record();
    const perfect = s.line.positions > 0 && s.line.correct === s.line.positions;
    if (reason === 'noUserMove') s.fb = { kind: 'hint', msg: { k: tt.source === 'rep' ? 'noUserMove' : 'libEnd' } };
    else if (reason === 'transposition') s.fb = { kind: 'ok', msg: s.fb.msg };
    else s.fb = { kind: 'done', msg: { k: 'lineDone', perfect } };
    playSound('success', settings.sound);
    force();
  };

  const arrive = () => {
    const sc = s.scope!;
    const node = sc.opening.nodes[s.nodeId];
    const kids = allowedChildren(sc, s.nodeId);
    const myTurn = turnOf(node.fen) === sc.side;
    if (!kids.length) return endLine(myTurn && node.children.length === 0 && s.nodeId !== sc.opening.rootId ? 'noUserMove' : 'end');
    if (myTurn) {
      s.phase = 'user';
      s.mistakesHere = 0;
      s.hintStage = 0;
      s.hintSquares = [];
      s.targetSquares = [];
      s.arrows = [];
      const prev = s.fb;
      // several prepared moves: say how many of them still lead to lines not played in this round
      const freshKids = kids.length > 1 ? kids.filter((k) => unplayedUnder(sc, k, s.played) > 0).length : 0;
      const fresh = freshKids > 0 && freshKids < kids.length ? freshKids : undefined;
      s.fb =
        prev.kind === 'info' && prev.msg.k === 'opponent'
          ? { kind: 'info', msg: { k: 'yourMove', n: kids.length, opp: prev.msg.san, fresh }, commentNode: prev.commentNode }
          : { kind: 'info', msg: { k: 'yourMove', n: kids.length, fresh }, commentNode: node.id };
      force();
    } else {
      s.phase = 'opponent';
      force();
      later(opponentMove, settings.animations ? 450 : 150);
    }
  };

  const opponentMove = () => {
    if (s.phase !== 'opponent') return;
    const sc = s.scope!;
    let next: string | null = null;
    if (s.replay) {
      const want = s.replay[s.path.length];
      if (want && allowedChildren(sc, s.nodeId).includes(want)) next = want;
    }
    if (!next) {
      const weights = opp === 'weak' ? needWeights(sc, cardOf) : undefined;
      next = chooseOpponent(sc, s.nodeId, opp, weights, Math.random, s.played);
    }
    if (!next) return endLine('end');
    const n = sc.opening.nodes[next];
    s.nodeId = next;
    s.path = [...s.path, next];
    s.lastMove = [n.uci.slice(0, 2), n.uci.slice(2, 4)];
    playSound(n.san.includes('x') ? 'capture' : 'move', settings.sound);
    s.fb = { kind: 'info', msg: { k: 'opponent', san: n.san }, commentNode: next };
    arrive();
  };

  const startLine = (replay: boolean) => {
    clearTimers();
    if (!s.scope) return;
    s.replay = replay ? [...s.path] : null;
    s.newRound = false;
    if (!replay && unplayedUnder(s.scope, s.scope.opening.rootId, s.played) === 0) {
      // every line of the scope was played: start a new round, but not with the line just played
      const last = s.path[s.path.length - 1];
      s.played = new Set(s.total > 1 && last ? [last] : []);
      s.newRound = s.total > 1;
    }
    s.line = zeroTally();
    s.recorded = false;
    s.marks = {};
    s.lastMove = null;
    s.errorSquare = null;
    s.fenOverride = null;
    s.endReason = null;
    s.nodeId = s.scope.opening.rootId;
    s.path = [s.nodeId];
    s.fb = { kind: 'info', msg: turnOf(s.scope.opening.nodes[s.nodeId].fen) === s.scope.side ? { k: 'none' } : { k: 'opponentStarts' } };
    arrive();
  };

  // init once the tree is available
  useEffect(() => {
    if (tt.status !== 'ok') return;
    if (s.scope) {
      // effects re-run (development strict mode): timers were cleared, resume the opponent
      if (s.phase === 'opponent') later(opponentMove, 300);
      return;
    }
    const tree: Opening = tt.tree!;
    s.scope = makeScope(tree, tt.side, focus);
    s.total = scopeLeaves(s.scope).length;
    setLastTraining(`train/line?${query.toString()}`, `${tt.title} · ${tt.side === 'w' ? t.white : t.black}`);
    startLine(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tt.status]);

  const markPosition = (grade: 'good' | 'hint' | 'fail') => {
    const sc = s.scope!;
    s.line.positions += 1;
    if (grade === 'good') s.line.correct += 1;
    if (s.hintStage > 0) s.line.hints += 1;
    if (tt.source === 'rep') {
      const idx = repIndex(getState().openings);
      const key = keyOf(idx, sc.opening.id, s.nodeId);
      if (key) gradePosition(sc.side, key, grade);
      if (grade !== 'good' && !s.repeat.some((r) => r.key === key)) s.repeat.push({ text: pathText(sc.opening, s.nodeId), side: sc.side, key });
    } else if (grade !== 'good') {
      const text = pathText(sc.opening, s.nodeId);
      if (!s.repeat.some((r) => r.text === text)) s.repeat.push({ text, side: sc.side });
    }
  };

  const onMove = (m: BoardMove): boolean => {
    if (s.phase !== 'user' || !s.scope) return false;
    const sc = s.scope;
    const uci = m.from + m.to + (m.promotion ?? '');
    const res = checkUserMove(sc, s.nodeId, uci, repMovesAt(s.nodeId));
    if (res.kind === 'wrong') {
      s.mistakesHere += 1;
      s.line.mistakes += 1;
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
    if (res.kind === 'outOfScope') {
      s.fb = { kind: 'hint', msg: { k: 'outOfScope', san: sc.opening.nodes[res.child].san } };
      force();
      return false;
    }
    const grade = gradeOf(s.mistakesHere, s.hintStage);
    markPosition(grade);
    if (res.kind === 'transposition') {
      const c = new Chess(sc.opening.nodes[s.nodeId].fen);
      c.move({ from: m.from, to: m.to, promotion: m.promotion });
      s.fenOverride = c.fen();
      s.lastMove = [m.from, m.to];
      s.fb = { kind: 'ok', msg: { k: 'transposition', san: res.san } };
      playSound('move', settings.sound);
      endLine('transposition');
      return true;
    }
    const n = sc.opening.nodes[res.child];
    s.marks = { ...s.marks, [res.child]: grade === 'good' ? 'ok' : grade };
    const alts = allowedChildren(sc, s.nodeId).filter((c) => c !== res.child).map((c) => sc.opening.nodes[c].san);
    s.nodeId = res.child;
    s.path = [...s.path, res.child];
    s.lastMove = [m.from, m.to];
    s.hintSquares = [];
    s.targetSquares = [];
    s.arrows = [];
    s.errorSquare = null;
    playSound(n.san.includes('x') ? 'capture' : 'move', settings.sound);
    s.fb = { kind: 'ok', msg: { k: 'correct', good: grade === 'good', san: n.san, alts }, commentNode: res.child };
    s.phase = 'opponent';
    force();
    later(arrive, 50);
    return true;
  };

  const hint = (stage: HintStage) => {
    if (s.phase !== 'user' || !s.scope) return;
    const sc = s.scope;
    const kids = orderByFresh(sc, allowedChildren(sc, s.nodeId), s.played);
    const h = hintInfo(sc.opening, kids);
    s.hintStage = Math.max(s.hintStage, stage) as HintStage;
    if (s.hintStage === 1) {
      s.hintSquares = h.from;
      s.fb = { kind: 'hint', msg: { k: 'hint1', pieces: h.pieces as PieceKey[] } };
    } else if (s.hintStage === 2) {
      s.hintSquares = h.from;
      s.targetSquares = h.to;
      s.fb = { kind: 'hint', msg: { k: 'hint2', squares: h.to } };
    } else {
      s.hintSquares = [];
      s.targetSquares = [];
      s.arrows = h.moves.map((mv, i) => ({ startSquare: mv.from, endSquare: mv.to, color: i === 0 ? 'rgba(40,170,90,0.85)' : 'rgba(40,130,220,0.8)' }));
      s.fb = { kind: 'hint', msg: { k: 'reveal', sans: h.moves.map((mv) => mv.san) } };
    }
    force();
  };

  const finish = () => {
    clearTimers();
    if (s.phase !== 'done' && s.phase !== 'summary') {
      s.session = addTally(s.session, s.line);
      if (s.line.positions) s.lines += 1;
      record();
    }
    s.phase = 'summary';
    force();
  };

  if (tt.status === 'loading') return <div className="page"><Loading /></div>;
  if (tt.status === 'missing') {
    return (
      <div className="page narrow">
        <Empty icon="🔎" title={t.openingNotFound} text={t.openingNotFoundText}>
          <button className="btn primary" onClick={() => navigate('train')}>{t.chooseOpening}</button>
        </Empty>
      </div>
    );
  }
  const sc = s.scope;
  if (!sc) return <div className="page"><Loading /></div>;

  if (s.phase === 'summary') {
    return (
      <div className="page narrow">
        <div className="card">
          <div className="eyebrow">{t.sessionDone}</div>
          <h1>{tt.title}</h1>
          <SessionSummary
            tally={s.session}
            lines={s.lines}
            repeat={s.repeat}
            onRepeat={() => {
              setPendingRepeat(s.repeat.filter((r) => r.key).map((r) => ({ side: r.side, key: r.key! })));
              navigate('train/repeat');
            }}
          >
            <button className="btn big" onClick={() => { s.session = zeroTally(); s.lines = 0; s.repeat = []; startLine(false); }}>{t.continueTraining}</button>
            <button className="btn big ghost" onClick={() => navigate('train')}>{t.toTrainingHub}</button>
          </SessionSummary>
        </div>
      </div>
    );
  }

  const o = sc.opening;
  const node = o.nodes[s.nodeId];
  const fen = s.fenOverride ?? node.fen;
  const feedbackText = s.phase === 'opponent' && s.fb.kind !== 'ok' ? t.opponentThinking : msgText(t, s.fb.msg) || t.yourMove(1);
  const comment = s.fb.commentNode ? nodeComment(o, s.fb.commentNode, lang) : undefined;
  const live = s.phase === 'done' ? s.session : addTally(s.session, s.line);
  const acc = live.positions ? Math.round((live.correct / live.positions) * 100) : null;

  return (
    <div className="layout">
      <section className="board-col">
        <div className="board-head">
          <span className={`side-dot ${sc.side}`} />
          <strong className="ellipsis">{tt.title}</strong>
          <span className="muted small nowrap">· {sc.side === 'w' ? t.forWhiteLower : t.forBlackLower}</span>
        </div>
        <Board
          id="train-board"
          fen={fen}
          orientation={sc.side === 'w' ? 'white' : 'black'}
          movable={s.phase === 'user' ? sc.side : 'none'}
          onMove={onMove}
          onIllegal={() => {
            if (s.phase !== 'user') return;
            s.fb = { kind: 'error', msg: { k: 'illegal' } };
            force();
          }}
          lastMove={s.lastMove}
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
              <div className="eyebrow">{mode === 'random' ? t.modeTitles.random : t.modeTitles.line} · {opp === 'random' ? t.oppRandomShort : t.oppWeakShort}</div>
              <h2 className="ellipsis">{tt.title}</h2>
            </div>
            <SideBadge side={sc.side} />
          </div>

          <div className={`feedback fb-${s.fb.kind}`} role="status" aria-live="polite" data-testid="feedback">
            <div>{feedbackText}</div>
            {s.newRound && s.phase !== 'done' && <div className="fb-comment" data-testid="new-round">🔁 {t.newRound(s.total)}</div>}
            {s.phase === 'done' && s.total === 1 && <div className="fb-comment" data-testid="single-line">ℹ️ {t.singleLine}</div>}
            {comment && <div className="fb-comment">{o.library ? '🏷 ' : '💬 '}{comment}</div>}
            {s.phase === 'done' && s.endReason === 'noUserMove' && tt.source === 'rep' && (
              <button className="btn small" onClick={() => navigate(`study/${o.id}?node=${s.nodeId}`)}>{t.addContinuation}</button>
            )}
          </div>

          {s.phase === 'done' ? (
            <div className="btn-grid">
              <button className="btn primary big" onClick={() => startLine(false)} autoFocus data-testid="next-line">{t.nextLine}</button>
              <button className="btn big" onClick={() => startLine(true)} data-testid="repeat-line">{t.repeatLine}</button>
            </div>
          ) : (
            <div className="btn-grid">
              <button className="btn big" onClick={() => hint((Math.min(2, s.hintStage + 1)) as HintStage)} disabled={s.phase !== 'user' || s.hintStage >= 2} data-testid="hint">
                {s.hintStage === 0 ? t.hintBtn : t.hintMoreBtn}
              </button>
              <button className="btn big" onClick={() => hint(3)} disabled={s.phase !== 'user'} data-testid="reveal">{t.revealBtn}</button>
            </div>
          )}

          <div className="section-label">{t.movesLabel}</div>
          <MoveList opening={o} path={s.path} current={s.nodeId} marks={s.marks} />

          <div className="session-summary">
            <span>{t.sessionLines}: <b>{s.lines}</b></span>
            {s.total > 1 && <span data-testid="lines-covered">{t.linesCovered}: <b>{Math.min(s.played.size, s.total)}/{s.total}</b></span>}
            <span>{t.movesMade}: <b>{live.positions}</b></span>
            <span>{t.mistakes}: <b>{live.mistakes}</b></span>
            {acc !== null && <span>{t.accuracy}: <b>{acc}%</b></span>}
          </div>

          <div className="row gap wrap">
            <button className="btn ghost" onClick={() => startLine(true)} disabled={s.path.length < 2}>{t.repeatLine}</button>
            <button className="btn ghost" onClick={() => startLine(false)}>{t.nextLineShort}</button>
            <button className="btn ghost" onClick={finish} data-testid="finish">{t.finishTraining}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
