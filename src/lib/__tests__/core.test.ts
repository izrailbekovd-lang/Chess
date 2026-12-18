import { describe, expect, it } from 'vitest';
import { SEED_OPENINGS } from '../../data/seed';
import { exportPgn, parsePgn } from '../pgn';
import { addMove, createOpening, deleteSubtree, leaves, mergeInto } from '../tree';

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

describe('pgn import warnings', () => {
  it('reports unsupported elements and keeps nested variations', () => {
    const [g] = parsePgn('1. e4 $1 {[%clk 0:03:00] good} e5 (1... c5 (1... e6) 2. Nf3) 2. Nf3 *');
    expect(g.errors).toEqual([]);
    expect(g.warnings).toEqual([
      { type: 'nag', count: 1 },
      { type: 'command', count: 1 },
    ]);
    const e4 = g.opening.nodes[g.opening.nodes[g.opening.rootId].children[0]];
    expect(e4.comment).toBe('good');
    expect(e4.children.map((c) => g.opening.nodes[c].san)).toEqual(['e5', 'c5', 'e6']);
  });
  it('reports a null move and unbalanced brackets', () => {
    const [g] = parsePgn('1. e4 e5 2. -- Nc6 *');
    expect(g.warnings).toContainEqual({ type: 'null', count: 1 });
    expect(leaves(g.opening)).toHaveLength(1);
    const [h] = parsePgn('1. e4 (1. d4 e5 *');
    expect(h.warnings).toContainEqual({ type: 'parens', count: 1 });
  });
  it('rejects text without moves', () => {
    const games = parsePgn('hello world');
    expect(games.every((x) => Object.keys(x.opening.nodes).length === 1)).toBe(true);
  });
});
