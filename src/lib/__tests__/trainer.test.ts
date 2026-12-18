import { describe, expect, it } from 'vitest';
import { positionKey } from '../chess/position';
import { parsePgn } from '../pgn';
import { blackCoverage, cardId, mistakesQueue, openingStats, quickQueue, repIndex, todayQueue } from '../repertoire';
import { review } from '../srs';
import { allowedChildren, checkUserMove, chooseOpponent, gradeOf, hintInfo, makeScope, needWeights, orderByFresh, scopeLeaves, unplayedUnder, variationOptions } from '../trainer';
import { pathTo, turnOf, type Opening } from '../tree';

function tree(pgn: string, side: 'w' | 'b'): Opening {
  const [g] = parsePgn(pgn, side);
  expect(g.errors).toEqual([]);
  return g.opening;
}
const child = (o: Opening, id: string, san: string) => o.nodes[id].children.find((c) => o.nodes[c].san === san)!;
function walk(o: Opening, sans: string[]) {
  let cur = o.rootId;
  for (const s of sans) cur = child(o, cur, s);
  return cur;
}

const sicilian = tree('1. e4 c5 2. Nf3 (2. c3 d5) (2. Nc3 Nc6) d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 (5... g6) *', 'b');

describe('position keys', () => {
  it('ignore move counters and an en-passant square that cannot be used', () => {
    expect(positionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).toBe(
      positionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 7'),
    );
    // en passant possible: the square is part of the key
    const ep = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
    expect(positionKey(ep)).not.toBe(positionKey(ep.replace(' f6 ', ' - ')));
    // castling rights and side to move matter
    expect(positionKey('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1')).not.toBe(positionKey('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'));
    expect(positionKey('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).not.toBe(positionKey('4k3/8/8/8/8/8/8/4K3 b - - 0 1'));
  });
});

describe('line training', () => {
  it('distinguishes correct, wrong and out-of-variation moves and accepts every prepared move', () => {
    const o = tree('1. e4 e5 2. Nf3 (2. Bc4) Nc6 *', 'w');
    const sc = makeScope(o, 'w');
    const e5 = walk(o, ['e4', 'e5']);
    expect(checkUserMove(sc, e5, 'g1f3').kind).toBe('correct');
    expect(checkUserMove(sc, e5, 'f1c4').kind).toBe('correct');
    expect(checkUserMove(sc, e5, 'd2d4').kind).toBe('wrong');
    // narrowed to the Bc4 line: Nf3 is in the tree but outside the chosen variation
    const sc2 = makeScope(o, 'w', walk(o, ['e4', 'e5', 'Bc4']));
    expect(checkUserMove(sc2, e5, 'g1f3').kind).toBe('outOfScope');
    expect(checkUserMove(sc2, e5, 'f1c4').kind).toBe('correct');
    expect(allowedChildren(sc2, o.rootId)).toEqual(o.nodes[o.rootId].children);
  });
  it('random opponent only plays prepared moves and covers all of them', () => {
    const sc = makeScope(sicilian, 'b');
    const c5 = walk(sicilian, ['e4', 'c5']);
    const seen = new Set<string>();
    let r = 0;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280), r / 233280);
    for (let i = 0; i < 60; i++) seen.add(sicilian.nodes[chooseOpponent(sc, c5, 'random', undefined, rnd)!].san);
    expect([...seen].sort()).toEqual(['Nc3', 'Nf3', 'c3']);
  });
  it('the weak mode steers to a branch with a mistake', () => {
    const sc = makeScope(sicilian, 'b');
    const c5 = walk(sicilian, ['e4', 'c5']);
    const c3 = child(sicilian, c5, 'c3');
    const cards: Record<string, ReturnType<typeof review>> = {};
    // every position learned except the one after 2. c3, which was failed
    for (const n of Object.values(sicilian.nodes)) cards[n.id] = review(review(review(undefined, 'good', 0), 'good', 0), 'good', 0);
    cards[c3] = review(undefined, 'fail', 0);
    const w = needWeights(sc, (id) => cards[id], 0);
    let hits = 0;
    for (let i = 0; i < 200; i++) if (chooseOpponent(sc, c5, 'weak', w) === c3) hits++;
    expect(hits).toBeGreaterThan(120);
  });
  it('next lines go through every line once before repeating', () => {
    for (const side of ['w', 'b'] as const) {
      const sc = makeScope(sicilian, side);
      const leaves = scopeLeaves(sc);
      expect(leaves.length).toBeGreaterThan(3);
      const played = new Set<string>();
      for (let line = 0; line < leaves.length; line++) {
        let id = sicilian.rootId;
        for (;;) {
          const kids = allowedChildren(sc, id);
          if (!kids.length) break;
          // the user follows the first suggested move (the hint puts unplayed branches first)
          id = turnOf(sicilian.nodes[id].fen) === side ? orderByFresh(sc, kids, played)[0] : chooseOpponent(sc, id, 'random', undefined, Math.random, played)!;
        }
        expect(played.has(id)).toBe(false);
        played.add(id);
      }
      expect(unplayedUnder(sc, sicilian.rootId, played)).toBe(0);
    }
  });
  it('staged hints and grading', () => {
    const o = sicilian;
    const at = walk(o, ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3']);
    const h = hintInfo(o, o.nodes[at].children);
    expect(h.pieces.sort()).toEqual(['P']);
    expect(h.to.sort()).toEqual(['a6', 'g6']);
    expect(gradeOf(0, 0)).toBe('good');
    expect(gradeOf(0, 1)).toBe('hint');
    expect(gradeOf(0, 2)).toBe('hint');
    expect(gradeOf(0, 3)).toBe('fail');
    expect(gradeOf(1, 0)).toBe('fail');
  });
  it('lists variations to choose from', () => {
    const opts = variationOptions(sicilian);
    expect(opts.map((x) => x.label)).toContain('1. e4 c5 2. c3');
    expect(opts.find((x) => x.label.endsWith('5. Nc3 g6'))).toBeTruthy();
  });
});

describe('repertoire by position (transpositions)', () => {
  // the same position after 1. d4 Nf6 2. c4 e6 and 1. c4 e6 2. d4 Nf6
  const a = tree('[Event "A"]\n\n1. d4 Nf6 2. c4 e6 3. Nc3 *', 'w');
  const b = tree('[Event "B"]\n\n1. c4 e6 2. d4 Nf6 3. Nf3 *', 'w');
  const openings = { [a.id]: a, [b.id]: b };
  it('stores one position once but keeps both paths and both moves', () => {
    const idx = repIndex(openings);
    const n1 = walk(a, ['d4', 'Nf6', 'c4', 'e6']);
    const n2 = walk(b, ['c4', 'e6', 'd4', 'Nf6']);
    const key = positionKey(a.nodes[n1].fen);
    expect(positionKey(b.nodes[n2].fen)).toBe(key);
    const pos = idx.positions.w.get(key)!;
    expect(pos.refs).toHaveLength(2);
    expect(pos.moves.map((m) => m.san).sort()).toEqual(['Nc3', 'Nf3']);
    // a move prepared in the other opening counts as a transposition, not a mistake
    expect(checkUserMove(makeScope(a, 'w'), n1, 'g1f3', pos.moves).kind).toBe('transposition');
    expect(pathTo(a, n1)).toHaveLength(5);
  });
  it('queues: today (due + limited new), mistakes, quick', () => {
    const idx = repIndex(openings);
    const keys = [...idx.positions.w.keys()];
    expect(keys.length).toBe(4); // start (shared), after 1.d4 Nf6, after 1.c4 e6, the shared position
    const now = 10 * 86400000;
    const cards = {
      [cardId('w', keys[0])]: review(undefined, 'good', now - 2 * 86400000), // due (1 day interval)
      [cardId('w', keys[1])]: review(undefined, 'fail', now), // due + weak
      [cardId('w', keys[2])]: review(review(review(undefined, 'good', now), 'good', now), 'good', now), // not due
    };
    const today = todayQueue(idx, cards, 1, now);
    expect(today.map((q) => q.key)).toEqual([keys[0], keys[1], today[2].key]);
    expect(today).toHaveLength(3);
    expect(mistakesQueue(idx, cards).map((q) => q.key)).toEqual([keys[1]]);
    expect(quickQueue(idx, cards, 2, () => 0.5, undefined, now)[0].key).toBe(keys[1]);
    const st = openingStats(idx, a, cards, now);
    expect(st.positions).toBe(3);
  });
  it('black coverage of 1.e4 / 1.d4 / 1.c4 / 1.Nf3', () => {
    const cov = blackCoverage({ [sicilian.id]: sicilian });
    expect(cov.map((c) => [c.san, c.answered])).toEqual([
      ['e4', true],
      ['d4', false],
      ['c4', false],
      ['Nf3', false],
    ]);
  });
});
