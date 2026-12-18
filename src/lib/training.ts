import type { Opening } from './tree';
import { turnOf } from './tree';
import type { Card } from './srs';
import { isDue, isLearned, isWeak } from './srs';
import { cardKey } from './store';

export type Focus = 'all' | 'due' | 'weak';

function relevance(focus: Focus, card: Card | undefined, now: number): number {
  if (focus === 'due') return isDue(card, now) ? 1 : 0;
  if (focus === 'weak') return isWeak(card) ? 1 : 0;
  let w = 1;
  if (!card) w += 2;
  else {
    if (isDue(card, now)) w += 2;
    if (isWeak(card)) w += 3;
  }
  return w;
}

/** Sum of relevance of trainable positions in the subtree rooted at nodeId (inclusive). */
export function subtreeWeights(opening: Opening, cards: Record<string, Card>, focus: Focus, now = Date.now()) {
  const memo: Record<string, number> = {};
  const visit = (id: string): number => {
    const n = opening.nodes[id];
    let w = 0;
    if (n.children.length && turnOf(n.fen) === opening.side) {
      w += relevance(focus, cards[cardKey(opening.id, id)], now);
    }
    for (const c of n.children) w += visit(c);
    memo[id] = w;
    return w;
  };
  visit(opening.rootId);
  return memo;
}

export function pickWeighted<T>(items: T[], weight: (t: T) => number, rnd = Math.random): T {
  const ws = items.map(weight);
  const total = ws.reduce((a, b) => a + b, 0);
  if (total <= 0) return items[Math.floor(rnd() * items.length)];
  let r = rnd() * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

/** Picks the opponent reply at nodeId, preferring branches the user needs to practice. */
export function chooseOpponentMove(
  opening: Opening,
  nodeId: string,
  cards: Record<string, Card>,
  focus: Focus,
  rnd = Math.random,
): string | null {
  const node = opening.nodes[nodeId];
  if (!node.children.length) return null;
  const weights = subtreeWeights(opening, cards, focus);
  // a small base keeps 'all' mode varied
  return pickWeighted(node.children, (c) => (weights[c] ?? 0) + (focus === 'all' ? 0.5 : 0), rnd);
}

export function countRelevant(opening: Opening, cards: Record<string, Card>, focus: Focus, now = Date.now()): number {
  if (focus === 'all') return 1;
  return subtreeWeights(opening, cards, focus, now)[opening.rootId] ?? 0;
}

/** Whether the user's correct moves at nodeId should be accepted: returns the matching child. */
export function matchUserMove(opening: Opening, nodeId: string, from: string, to: string, promotion?: string): string | null {
  const node = opening.nodes[nodeId];
  const candidates = node.children.filter((c) => opening.nodes[c].uci.slice(0, 4) === from + to);
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  return candidates.find((c) => opening.nodes[c].uci[4] === promotion) ?? candidates[0];
}

export interface OpeningStats {
  positions: number;
  learned: number;
  due: number;
  weak: number;
  unseen: number;
  lines: number;
  linesLearned: number;
  correct: number;
  seen: number;
}

export function openingStats(opening: Opening, cards: Record<string, Card>, now = Date.now()): OpeningStats {
  const s: OpeningStats = { positions: 0, learned: 0, due: 0, weak: 0, unseen: 0, lines: 0, linesLearned: 0, correct: 0, seen: 0 };
  const walk = (id: string, allLearned: boolean) => {
    const n = opening.nodes[id];
    let learnedSoFar = allLearned;
    if (n.children.length && turnOf(n.fen) === opening.side) {
      const card = cards[cardKey(opening.id, id)];
      s.positions++;
      if (!card) s.unseen++;
      else {
        s.seen += card.seen;
        s.correct += card.correct;
      }
      if (isLearned(card)) s.learned++;
      else learnedSoFar = false;
      if (card && isDue(card, now)) s.due++;
      if (isWeak(card)) s.weak++;
    }
    if (!n.children.length) {
      if (id !== opening.rootId) {
        s.lines++;
        if (learnedSoFar) s.linesLearned++;
      }
      return;
    }
    for (const c of n.children) walk(c, learnedSoFar);
  };
  walk(opening.rootId, true);
  return s;
}

/** Text for the "today" card: positions to repeat and new ones. */
export function todayLabel(openings: Opening[], cards: Record<string, Card>): { total: number; text: string } {
  let due = 0;
  let fresh = 0;
  for (const o of openings) {
    const st = openingStats(o, cards);
    due += st.due;
    fresh += st.unseen;
  }
  const parts: string[] = [];
  if (due) parts.push(`${due} к повторению`);
  if (fresh) parts.push(`${fresh} новых позиций`);
  return { total: due + fresh, text: parts.length ? parts.join(' · ') : 'Всё повторено — отличная работа!' };
}
