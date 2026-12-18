/**
 * Simple spaced repetition (SM-2 flavoured) for opening positions.
 * Each card = one position in an opening where the trainee must find a move.
 */
export type Grade = 'good' | 'hint' | 'fail';

export interface Card {
  /** timestamp (ms) when the card becomes due */
  due: number;
  /** interval in days */
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  streak: number;
  seen: number;
  correct: number;
  last?: Grade;
  lastReviewed?: number;
}

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;

export const LEARNED_INTERVAL = 3;

export function newCard(now = Date.now()): Card {
  return { due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0, streak: 0, seen: 0, correct: 0 };
}

export function review(card: Card | undefined, grade: Grade, now = Date.now()): Card {
  const c: Card = { ...(card ?? newCard(now)) };
  c.seen += 1;
  c.lastReviewed = now;
  c.last = grade;
  if (grade === 'fail') {
    c.lapses += 1;
    c.streak = 0;
    c.reps = 0;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.interval = 0;
    c.due = now + 10 * MIN;
  } else if (grade === 'hint') {
    c.streak = 0;
    c.ease = Math.max(1.3, c.ease - 0.15);
    c.interval = c.interval < 1 ? 0.5 : Math.max(1, c.interval * 0.6);
    c.due = now + c.interval * DAY;
  } else {
    c.correct += 1;
    c.streak += 1;
    c.reps += 1;
    if (c.interval < 1) c.interval = 1;
    else if (c.interval < 3) c.interval = 3;
    else c.interval = Math.round(c.interval * c.ease * 10) / 10;
    c.interval = Math.min(c.interval, 365);
    c.ease = Math.min(3, c.ease + 0.05);
    c.due = now + c.interval * DAY;
  }
  return c;
}

export function isDue(card: Card | undefined, now = Date.now()): boolean {
  return !card || card.due <= now;
}

export function isLearned(card: Card | undefined): boolean {
  return !!card && card.interval >= LEARNED_INTERVAL;
}

/** Positions the user has trouble with. */
export function isWeak(card: Card | undefined): boolean {
  if (!card) return false;
  return card.last === 'fail' || card.last === 'hint' || (card.lapses > 0 && card.streak < 2);
}

/** 0..1 how well a card is known, used for weighting. */
export function strength(card: Card | undefined): number {
  if (!card) return 0;
  return Math.min(1, card.interval / 30);
}
