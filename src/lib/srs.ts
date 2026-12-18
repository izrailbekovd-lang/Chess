/**
 * Spaced repetition for repertoire positions.
 * One card = one position (side to move + position key) where the trainee must find a move.
 *
 * Intervals follow the ladder 1 → 3 → 7 → 14 → 30 days:
 *  - correct without help: one step up (after 30 days the interval keeps doubling, up to 180);
 *  - correct after a hint: one step down, shown again after that step's interval (at least 1 day);
 *  - mistake or revealed move: back to the start, due immediately (it is also re-asked at the end of the session).
 *
 * A position counts as learned when it reached the 7-day step, i.e. it was answered correctly
 * without hints at least three times in a row.
 */
export type Grade = 'good' | 'hint' | 'fail';

export const LADDER = [1, 3, 7, 14, 30];
export const MAX_INTERVAL = 180;
/** step from which a position is considered learned (interval ≥ 7 days) */
export const LEARNED_STEP = 3;

export interface Card {
  /** when the card was first reviewed */
  added: number;
  /** timestamp (ms) when the card becomes due */
  due: number;
  /** current interval in days (0 = due again now) */
  interval: number;
  /** position on the ladder: 0 = new/failed, 1 = 1 day, … 5 = 30 days and more */
  step: number;
  seen: number;
  correct: number;
  errors: number;
  hints: number;
  /** correct answers without help in a row */
  streak: number;
  lastGrade?: Grade;
  lastReviewed?: number;
}

export const DAY = 24 * 60 * 60 * 1000;

export function newCard(now = Date.now()): Card {
  return { added: now, due: now, interval: 0, step: 0, seen: 0, correct: 0, errors: 0, hints: 0, streak: 0 };
}

export function review(card: Card | undefined, grade: Grade, now = Date.now()): Card {
  const c: Card = { ...(card ?? newCard(now)) };
  c.seen += 1;
  c.lastReviewed = now;
  c.lastGrade = grade;
  if (grade === 'good') {
    c.correct += 1;
    c.streak += 1;
    if (c.step < LADDER.length) {
      c.step += 1;
      c.interval = LADDER[c.step - 1];
    } else {
      c.interval = Math.min(MAX_INTERVAL, Math.max(LADDER.at(-1)!, c.interval) * 2);
    }
  } else if (grade === 'hint') {
    c.hints += 1;
    c.streak = 0;
    c.step = Math.max(0, c.step - 1);
    c.interval = c.step > 0 ? LADDER[c.step - 1] : 1;
  } else {
    c.errors += 1;
    c.streak = 0;
    c.step = 0;
    c.interval = 0;
  }
  c.due = now + c.interval * DAY;
  return c;
}

export function endOfDay(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** Due today (any time until the end of the current day). */
export function isDue(card: Card | undefined, now = Date.now()): boolean {
  return !!card && card.due <= endOfDay(now);
}

export function isLearned(card: Card | undefined): boolean {
  return !!card && card.step >= LEARNED_STEP;
}

/** Positions with real mistakes or hints that have not been fixed by two clean answers in a row. */
export function isWeak(card: Card | undefined): boolean {
  if (!card) return false;
  if (card.lastGrade === 'fail' || card.lastGrade === 'hint') return true;
  return card.errors + card.hints > 0 && card.streak < 2;
}

/** Converts a card of the first app version (SM-2 like) to the ladder format. */
export function migrateCard(old: Record<string, unknown>): Card {
  const num = (k: string, d = 0) => (typeof old[k] === 'number' && Number.isFinite(old[k]) ? (old[k] as number) : d);
  const interval = num('interval');
  let step = 0;
  for (let i = 0; i < LADDER.length; i++) if (interval >= LADDER[i]) step = i + 1;
  const last = old.last === 'good' || old.last === 'hint' || old.last === 'fail' ? (old.last as Grade) : old.lastGrade === 'good' || old.lastGrade === 'hint' || old.lastGrade === 'fail' ? (old.lastGrade as Grade) : undefined;
  if ('step' in old && typeof old.step === 'number') {
    return { ...newCard(), ...(old as Partial<Card>) } as Card;
  }
  const lastReviewed = num('lastReviewed', 0) || undefined;
  return {
    added: lastReviewed ?? Date.now(),
    due: num('due', Date.now()),
    interval: step ? interval : 0,
    step,
    seen: num('seen'),
    correct: num('correct'),
    errors: num('lapses'),
    hints: last === 'hint' ? 1 : 0,
    streak: num('streak'),
    lastGrade: last,
    lastReviewed,
  };
}

/** Merges two cards of the same position (e.g. reached by different move orders in the old format). */
export function mergeCards(a: Card, b: Card): Card {
  const latest = (a.lastReviewed ?? 0) >= (b.lastReviewed ?? 0) ? a : b;
  return {
    added: Math.min(a.added, b.added),
    due: Math.min(a.due, b.due),
    interval: Math.min(a.interval, b.interval),
    step: Math.min(a.step, b.step),
    seen: a.seen + b.seen,
    correct: a.correct + b.correct,
    errors: a.errors + b.errors,
    hints: a.hints + b.hints,
    streak: Math.min(a.streak, b.streak),
    lastGrade: latest.lastGrade,
    lastReviewed: latest.lastReviewed,
  };
}
