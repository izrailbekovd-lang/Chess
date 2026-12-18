import { Stat } from '../components/ui';
import { addHistory, type SessionRecord, type TrainMode } from '../lib/store';
import { uid, type Side } from '../lib/tree';
import { useT, type Dict } from '../i18n';

/** Letter of the moving piece (SAN), P for pawns, O for castling. */
export type PieceKey = keyof Dict['pieces'];

/** Feedback is kept as data and turned into text when drawn, so a language switch updates it at once. */
export type Msg =
  | { k: 'none' }
  | { k: 'yourMove'; n: number; opp?: string; fresh?: number }
  | { k: 'opponent'; san: string }
  | { k: 'opponentStarts' }
  | { k: 'wrong'; again: boolean }
  | { k: 'illegal' }
  | { k: 'outOfScope'; san: string }
  | { k: 'transposition'; san: string }
  | { k: 'correct'; good: boolean; san: string; alts: string[] }
  | { k: 'hint1'; pieces: PieceKey[] }
  | { k: 'hint2'; squares: string[] }
  | { k: 'reveal'; sans: string[]; memory?: boolean }
  | { k: 'lineDone'; perfect: boolean }
  | { k: 'noUserMove' }
  | { k: 'libEnd' }
  | { k: 'drillAsk'; n: number; memory: boolean }
  | { k: 'requeued' };

export type FbKind = 'info' | 'ok' | 'error' | 'hint' | 'done';

export function msgText(t: Dict, m: Msg): string {
  switch (m.k) {
    case 'none':
      return '';
    case 'yourMove':
      return (m.opp ? t.opponentMoved(m.opp) + ' ' : '') + t.yourMove(m.n) + (m.fresh ? ' ' + t.freshMoves(m.fresh) : '');
    case 'opponent':
      return t.opponentMoved(m.san);
    case 'opponentStarts':
      return t.opponentStarts;
    case 'wrong':
      return m.again ? t.wrongAgain : t.wrongMove;
    case 'illegal':
      return t.illegalMove;
    case 'outOfScope':
      return t.outOfScope(m.san);
    case 'transposition':
      return t.transpositionMove(m.san);
    case 'correct':
      return t.correct(m.good, m.san, m.alts);
    case 'hint1':
      return t.hintPiece(m.pieces.map((p) => t.pieces[p]).join(` ${t.or} `));
    case 'hint2':
      return t.hintSquare(m.squares.join(` ${t.or} `));
    case 'reveal':
      return t.revealText(m.sans.join(` ${t.or} `)) + (m.memory ? ' ' + t.revealCountsAsError : '');
    case 'lineDone':
      return m.perfect ? t.lineDonePerfect : t.lineDone;
    case 'noUserMove':
      return t.noUserMoveInRep;
    case 'libEnd':
      return t.libLineEnd;
    case 'drillAsk':
      return t.drillAsk(m.n) + (m.memory ? ' ' + t.memoryNoHints : '');
    case 'requeued':
      return t.requeued;
  }
}

export function pieceOf(san: string): PieceKey {
  const c = san[0];
  return c === 'N' || c === 'B' || c === 'R' || c === 'Q' || c === 'K' || c === 'O' ? c : 'P';
}

export interface Tally {
  positions: number;
  correct: number;
  mistakes: number;
  hints: number;
}

export const zeroTally = (): Tally => ({ positions: 0, correct: 0, mistakes: 0, hints: 0 });

export function addTally(a: Tally, b: Tally): Tally {
  return { positions: a.positions + b.positions, correct: a.correct + b.correct, mistakes: a.mistakes + b.mistakes, hints: a.hints + b.hints };
}

export function saveRecord(mode: TrainMode, source: 'rep' | 'lib', tally: Tally, extra: { side?: Side; openingId?: string; openingName?: string }) {
  if (!tally.positions && !tally.mistakes) return;
  const rec: SessionRecord = {
    id: uid('h'),
    date: Date.now(),
    mode,
    source,
    ...extra,
    total: tally.positions,
    correct: tally.correct,
    hints: tally.hints,
    mistakes: tally.mistakes,
  };
  addHistory(rec);
}

export interface RepeatItem {
  text: string;
  side: Side;
  /** position key (repertoire positions only) */
  key?: string;
}

/** Positions to repeat right away, handed over from a session summary to the "repeat" drill. */
let pendingRepeat: { side: Side; key: string }[] = [];
export function setPendingRepeat(items: { side: Side; key: string }[]) {
  pendingRepeat = items;
}
export function takePendingRepeat() {
  return [...pendingRepeat];
}

export function SessionSummary({ tally, lines, repeat, onRepeat, children }: { tally: Tally; lines?: number; repeat: RepeatItem[]; onRepeat?: () => void; children?: React.ReactNode }) {
  const t = useT();
  const acc = tally.positions ? Math.round((tally.correct / tally.positions) * 100) : null;
  return (
    <div className="summary" data-testid="summary">
      <div className="result-stats">
        <Stat label={t.movesMade} value={tally.positions} />
        <Stat label={t.mistakes} value={tally.mistakes} />
        <Stat label={t.hints} value={tally.hints} />
        <Stat label={t.accuracy} value={acc === null ? '—' : `${acc}%`} hint={t.accuracyHint} />
        {lines !== undefined && <Stat label={t.linesDone} value={lines} />}
      </div>
      <div className="section-label">{t.positionsToRepeat}</div>
      {repeat.length ? (
        <ul className="repeat-list">
          {repeat.map((r, i) => (
            <li key={i} className="mono small">{r.text || t.treeStart}</li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{t.nothingToRepeat}</p>
      )}
      <div className="btn-grid">
        {onRepeat && repeat.some((r) => r.key) && (
          <button className="btn primary big" onClick={onRepeat} data-testid="repeat-now">{t.repeatNow}</button>
        )}
        {children}
      </div>
    </div>
  );
}
