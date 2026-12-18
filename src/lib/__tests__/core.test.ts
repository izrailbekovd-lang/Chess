import { describe, expect, it } from 'vitest';
import { SEED_OPENINGS } from '../../data/seed';
import { exportPgn, parsePgn } from '../pgn';
import { addMove, createOpening, deleteSubtree, leaves, mergeInto, trainablePositions } from '../tree';
import { isLearned, review } from '../srs';
import { chooseOpponentMove, matchUserMove, openingStats } from '../training';

describe('seed openings', () => {
  for (const s of SEED_OPENINGS) {
    it(`parses ${s.name} without errors`, () => {
      const [g] = parsePgn(s.pgn, s.side);
      expect(g.errors).toEqual([]);
      expect(leaves(g.opening).length).toBeGreaterThan(2);
    });
  }
});

describe('pgn', () => {
  it('parses variations and comments', () => {
    const [g] = parsePgn('[Event "Test"]\n\n1. e4 {king pawn} e5 (1... c5 2. Nf3) 2. Nf3 Nc6 (2... d6 3. d4) 3. Bb5 *');
    const o = g.opening;
    expect(g.errors).toEqual([]);
    expect(o.name).toBe('Test');
    const root = o.nodes[o.rootId];
    expect(root.children).toHaveLength(1);
    const e4 = o.nodes[root.children[0]];
    expect(e4.comment).toBe('king pawn');
    expect(e4.children.map((c) => o.nodes[c].san)).toEqual(['e5', 'c5']);
    expect(leaves(o).length).toBe(3);
  });

  it('round-trips export -> import', () => {
    for (const s of SEED_OPENINGS) {
      const [g] = parsePgn(s.pgn, s.side);
      const text = exportPgn(g.opening);
      const [g2] = parsePgn(text);
      expect(g2.errors).toEqual([]);
      expect(g2.opening.side).toBe(s.side);
      expect(Object.keys(g2.opening.nodes).length).toBe(Object.keys(g.opening.nodes).length);
      expect(exportPgn(g2.opening)).toBe(text);
    }
  });

  it('parses multiple games and reports illegal moves', () => {
    const games = parsePgn('[Event "A"]\n\n1. e4 e5 *\n\n[Event "B"]\n\n1. d4 Ke5 *');
    expect(games).toHaveLength(2);
    expect(games[1].errors.length).toBe(1);
  });

  it('handles move numbers glued to moves and NAGs', () => {
    const [g] = parsePgn('1.e4 $1 e5!? 2.Nf3 Nc6 3.Bc4 *');
    expect(g.errors).toEqual([]);
    expect(leaves(g.opening)).toHaveLength(1);
  });
});

describe('tree', () => {
  it('adds, dedupes, deletes and merges', () => {
    const o = createOpening('x', 'w');
    const a = addMove(o, o.rootId, 'e4')!;
    expect(addMove(o, o.rootId, { from: 'e2', to: 'e4' })).toBe(a);
    expect(addMove(o, o.rootId, 'e5')).toBeNull();
    const b = addMove(o, a, 'c5')!;
    addMove(o, a, 'e5');
    deleteSubtree(o, b);
    expect(o.nodes[a].children).toHaveLength(1);
    const o2 = createOpening('y', 'w');
    addMove(o2, o2.rootId, 'd4');
    mergeInto(o, o2);
    expect(o.nodes[o.rootId].children).toHaveLength(2);
  });
});

describe('srs', () => {
  it('grows intervals on success and resets on fail', () => {
    let c = review(undefined, 'good', 0);
    expect(c.interval).toBe(1);
    c = review(c, 'good', 0);
    expect(c.interval).toBe(3);
    expect(isLearned(c)).toBe(true);
    c = review(c, 'good', 0);
    expect(c.interval).toBeGreaterThan(3);
    c = review(c, 'fail', 0);
    expect(c.interval).toBe(0);
    expect(c.lapses).toBe(1);
    expect(isLearned(c)).toBe(false);
  });
});

describe('training', () => {
  const [g] = parsePgn(SEED_OPENINGS[2].pgn, 'b'); // Sicilian, black
  const o = g.opening;
  it('opponent picks from children, user moves are matched', () => {
    const first = chooseOpponentMove(o, o.rootId, {}, 'all')!;
    expect(o.nodes[first].san).toBe('e4');
    expect(matchUserMove(o, first, 'c7', 'c5')).toBeTruthy();
    expect(matchUserMove(o, first, 'e7', 'e5')).toBeNull();
  });
  it('weak focus steers to weak branch', () => {
    // mark the Alapin position (after 2. c3) as failed
    const e4 = o.nodes[o.rootId].children[0];
    const c5 = o.nodes[e4].children[0];
    const c3 = o.nodes[c5].children.find((c) => o.nodes[c].san === 'c3')!;
    const cards = { [`${o.id}:${c3}`]: review(undefined, 'fail') };
    for (let i = 0; i < 20; i++) expect(chooseOpponentMove(o, c5, cards, 'weak')).toBe(c3);
    const st = openingStats(o, cards);
    expect(st.weak).toBe(1);
    expect(st.positions).toBe(trainablePositions(o).length);
    expect(st.lines).toBe(leaves(o).length);
  });
});
