import { positionKey } from './chess/position';
import type { Card } from './srs';
import { isDue, isLearned, isWeak } from './srs';
import { turnOf, type Opening, type Side } from './tree';

/** A node of a repertoire opening. */
export interface Ref {
  o: string;
  n: string;
}

export interface RepMove {
  uci: string;
  san: string;
  refs: Ref[];
}

/** A position where it is the repertoire side's turn and at least one move is prepared. */
export interface RepPosition {
  key: string;
  side: Side;
  fen: string;
  refs: Ref[];
  moves: RepMove[];
  /** smallest depth (ply) at which the position occurs, used for ordering new positions */
  depth: number;
}

export interface RepIndex {
  /** trainable positions per side, keyed by position key */
  positions: Record<Side, Map<string, RepPosition>>;
  /** position key of every node: `${openingId}:${nodeId}` → key */
  nodeKey: Map<string, string>;
  /** every node (any side to move) grouped by position key, to show transpositions */
  byKey: Map<string, Ref[]>;
}

/** SRS card id of a position */
export function cardId(side: Side, key: string): string {
  return `${side}|${key}`;
}

const cache = new WeakMap<Record<string, Opening>, RepIndex>();

/** Index of the repertoire by position. Memoized by the openings object (the store replaces it on every change). */
export function repIndex(openings: Record<string, Opening>): RepIndex {
  const hit = cache.get(openings);
  if (hit) return hit;
  const idx: RepIndex = { positions: { w: new Map(), b: new Map() }, nodeKey: new Map(), byKey: new Map() };
  for (const o of Object.values(openings)) {
    const depth: Record<string, number> = { [o.rootId]: 0 };
    const stack = [o.rootId];
    while (stack.length) {
      const id = stack.pop()!;
      const n = o.nodes[id];
      if (!n) continue;
      const key = positionKey(n.fen);
      idx.nodeKey.set(`${o.id}:${id}`, key);
      const refs = idx.byKey.get(key);
      if (refs) refs.push({ o: o.id, n: id });
      else idx.byKey.set(key, [{ o: o.id, n: id }]);
      for (const c of n.children) {
        depth[c] = depth[id] + 1;
        stack.push(c);
      }
      if (!n.children.length || turnOf(n.fen) !== o.side) continue;
      const map = idx.positions[o.side];
      let p = map.get(key);
      if (!p) {
        p = { key, side: o.side, fen: n.fen, refs: [], moves: [], depth: depth[id] };
        map.set(key, p);
      }
      p.depth = Math.min(p.depth, depth[id]);
      p.refs.push({ o: o.id, n: id });
      for (const c of n.children) {
        const child = o.nodes[c];
        const m = p.moves.find((x) => x.uci === child.uci);
        if (m) m.refs.push({ o: o.id, n: c });
        else p.moves.push({ uci: child.uci, san: child.san, refs: [{ o: o.id, n: c }] });
      }
    }
  }
  cache.set(openings, idx);
  return idx;
}

export function keyOf(idx: RepIndex, openingId: string, nodeId: string): string {
  return idx.nodeKey.get(`${openingId}:${nodeId}`) ?? '';
}

/** Trainable position of a node (only if it is the opening side's turn and moves are prepared). */
export function positionOfNode(idx: RepIndex, o: Opening, nodeId: string): RepPosition | undefined {
  return idx.positions[o.side].get(keyOf(idx, o.id, nodeId));
}

export interface OpeningStats {
  /** unique trainable positions */
  positions: number;
  learned: number;
  due: number;
  weak: number;
  unseen: number;
  lines: number;
  linesLearned: number;
}

/** Stats of one repertoire opening; positions shared with other openings (transpositions) are counted once here. */
export function openingStats(idx: RepIndex, o: Opening, cards: Record<string, Card>, now = Date.now()): OpeningStats {
  const s: OpeningStats = { positions: 0, learned: 0, due: 0, weak: 0, unseen: 0, lines: 0, linesLearned: 0 };
  const seen = new Set<string>();
  const walk = (id: string, allLearned: boolean) => {
    const n = o.nodes[id];
    if (!n) return;
    let learnedSoFar = allLearned;
    if (n.children.length && turnOf(n.fen) === o.side) {
      const key = keyOf(idx, o.id, id);
      const card = cards[cardId(o.side, key)];
      if (!seen.has(key)) {
        seen.add(key);
        s.positions++;
        if (!card) s.unseen++;
        if (isLearned(card)) s.learned++;
        if (isDue(card, now)) s.due++;
        if (isWeak(card)) s.weak++;
      }
      if (!isLearned(card)) learnedSoFar = false;
    }
    if (!n.children.length) {
      if (id !== o.rootId) {
        s.lines++;
        if (learnedSoFar) s.linesLearned++;
      }
      return;
    }
    for (const c of n.children) walk(c, learnedSoFar);
  };
  walk(o.rootId, true);
  return s;
}

export interface RepertoireTotals {
  positions: number;
  learned: number;
  due: number;
  weak: number;
  unseen: number;
  bySide: Record<Side, { positions: number; learned: number; due: number }>;
}

/** Totals over the whole repertoire, each position counted once per side. */
export function repertoireTotals(idx: RepIndex, cards: Record<string, Card>, now = Date.now()): RepertoireTotals {
  const t: RepertoireTotals = { positions: 0, learned: 0, due: 0, weak: 0, unseen: 0, bySide: { w: { positions: 0, learned: 0, due: 0 }, b: { positions: 0, learned: 0, due: 0 } } };
  for (const side of ['w', 'b'] as Side[]) {
    for (const p of idx.positions[side].values()) {
      const c = cards[cardId(side, p.key)];
      t.positions++;
      t.bySide[side].positions++;
      if (!c) t.unseen++;
      if (isLearned(c)) {
        t.learned++;
        t.bySide[side].learned++;
      }
      if (isDue(c, now)) {
        t.due++;
        t.bySide[side].due++;
      }
      if (isWeak(c)) t.weak++;
    }
  }
  return t;
}

/** How many new (never trained) positions may still be introduced today. */
export function newLeftToday(cards: Record<string, Card>, perDay: number, now = Date.now()): number {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  let introduced = 0;
  for (const c of Object.values(cards)) if (c.added >= start.getTime()) introduced++;
  return Math.max(0, perDay - introduced);
}

export interface QueueItem {
  side: Side;
  key: string;
}

function allPositions(idx: RepIndex, filter?: (p: RepPosition) => boolean): RepPosition[] {
  const out: RepPosition[] = [];
  for (const side of ['w', 'b'] as Side[]) for (const p of idx.positions[side].values()) if (!filter || filter(p)) out.push(p);
  return out;
}

function inOpenings(p: RepPosition, openingIds?: string[]) {
  return !openingIds || p.refs.some((r) => openingIds.includes(r.o));
}

/** Positions for "training for today": due positions first (oldest first), then a limited number of new ones. */
export function todayQueue(idx: RepIndex, cards: Record<string, Card>, newLimit: number, now = Date.now()): QueueItem[] {
  const due = allPositions(idx, (p) => isDue(cards[cardId(p.side, p.key)], now)).sort(
    (a, b) => cards[cardId(a.side, a.key)].due - cards[cardId(b.side, b.key)].due,
  );
  const fresh = allPositions(idx, (p) => !cards[cardId(p.side, p.key)])
    .sort((a, b) => a.depth - b.depth)
    .slice(0, newLimit);
  return [...due, ...fresh].map((p) => ({ side: p.side, key: p.key }));
}

/** Positions with real mistakes, the most troublesome first. */
export function mistakesQueue(idx: RepIndex, cards: Record<string, Card>, openingIds?: string[]): QueueItem[] {
  return allPositions(idx, (p) => inOpenings(p, openingIds) && isWeak(cards[cardId(p.side, p.key)]))
    .sort((a, b) => {
      const ca = cards[cardId(a.side, a.key)];
      const cb = cards[cardId(b.side, b.key)];
      return cb.errors + cb.hints - (ca.errors + ca.hints) || (ca.lastReviewed ?? 0) - (cb.lastReviewed ?? 0);
    })
    .map((p) => ({ side: p.side, key: p.key }));
}

function shuffle<T>(a: T[], rnd: () => number): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/**
 * Quick training / memory check: n positions. Due and weak positions first, then the rest
 * in random order (the random order is not a popularity ranking).
 */
export function quickQueue(idx: RepIndex, cards: Record<string, Card>, n: number, rnd = Math.random, openingIds?: string[], now = Date.now()): QueueItem[] {
  const all = allPositions(idx, (p) => inOpenings(p, openingIds));
  const prio = (p: RepPosition) => {
    const c = cards[cardId(p.side, p.key)];
    return isWeak(c) ? 0 : isDue(c, now) ? 1 : !c ? 2 : 3;
  };
  const shuffled = shuffle(all, rnd);
  shuffled.sort((a, b) => prio(a) - prio(b));
  return shuffled.slice(0, n).map((p) => ({ side: p.side, key: p.key }));
}

export const BLACK_FIRST_MOVES = ['e2e4', 'd2d4', 'c2c4', 'g1f3'] as const;

export interface Coverage {
  uci: string;
  san: string;
  /** a black opening contains this first move of White */
  present: boolean;
  /** …and a prepared reply of Black */
  answered: boolean;
  openingIds: string[];
}

/** Black repertoire coverage of White's main first moves. */
export function blackCoverage(openings: Record<string, Opening>): Coverage[] {
  const SAN: Record<string, string> = { e2e4: 'e4', d2d4: 'd4', c2c4: 'c4', g1f3: 'Nf3' };
  return BLACK_FIRST_MOVES.map((uci) => {
    const ids: string[] = [];
    let present = false;
    let answered = false;
    for (const o of Object.values(openings)) {
      if (o.side !== 'b') continue;
      const root = o.nodes[o.rootId];
      if (positionKey(root.fen) !== positionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')) continue;
      const child = root.children.map((c) => o.nodes[c]).find((n) => n.uci === uci);
      if (!child) continue;
      present = true;
      ids.push(o.id);
      if (child.children.length) answered = true;
    }
    return { uci, san: SAN[uci], present, answered, openingIds: ids };
  });
}

/** Other places in the repertoire where the same position occurs (transpositions). */
export function transpositions(idx: RepIndex, openingId: string, nodeId: string, pathOf: (r: Ref) => string[] | null): Ref[] {
  const key = keyOf(idx, openingId, nodeId);
  if (!key) return [];
  const mine = pathOf({ o: openingId, n: nodeId })?.join(' ');
  return (idx.byKey.get(key) ?? []).filter((r) => !(r.o === openingId && r.n === nodeId) && pathOf(r)?.join(' ') !== mine);
}
