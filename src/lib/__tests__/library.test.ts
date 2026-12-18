import { describe, expect, it } from 'vitest';
import raw from '../../data/openings.json';
import { buildLibrary, buildTree, groupBranches, parseMoveQuery, searchLibrary } from '../library';
import { POPULAR, FAMILY_NAMES } from '../library/popular';
import { leaves } from '../tree';

const lib = buildLibrary(raw as never);

describe('opening library (Lichess chess-openings)', () => {
  it('contains every valid record of the source files', () => {
    // a.tsv … e.tsv have 823 + 781 + 1250 + 644 + 367 data rows, all valid
    expect(lib.entries.length).toBe(3865);
    expect((raw as { count: number }).count).toBe(3865);
    expect(lib.license).toBe('CC0-1.0');
  });
  it('move sequences are unique and parents are real prefixes', () => {
    expect(new Set(lib.entries.map((e) => e.uci.join(' '))).size).toBe(lib.entries.length);
    for (const e of lib.entries) {
      if (e.parent < 0) continue;
      const p = lib.entries[e.parent];
      expect(e.uci.slice(0, p.uci.length)).toEqual(p.uci);
      expect(p.children).toContain(e.idx);
    }
  });
  it('one ECO code can hold several variations', () => {
    expect(lib.entries.filter((e) => e.eco === 'B90').length).toBeGreaterThan(1);
  });
  it('every popular opening and translated family exists in the data', () => {
    const families = new Set(lib.entries.map((e) => e.family));
    for (const p of POPULAR) for (const f of p.families) expect(families.has(f), f).toBe(true);
    for (const f of Object.keys(FAMILY_NAMES)) expect(families.has(f), f).toBe(true);
    // every family in the data has a Russian and an Uzbek name
    for (const f of families) expect(FAMILY_NAMES[f]?.ru && FAMILY_NAMES[f]?.uz, f).toBeTruthy();
    expect(lib.groups.filter((g) => g.popular)).toHaveLength(POPULAR.length);
    // each entry belongs to exactly one group
    expect(lib.groups.reduce((a, g) => a + g.entries.length, 0)).toBe(lib.entries.length);
  });
  it('the Sicilian contains the Najdorf and the Dragon', () => {
    const g = lib.groupById.get('sicilian')!;
    const names = groupBranches(lib, g).map((b) => b.name);
    expect(names).toContain('Najdorf Variation');
    expect(names).toContain('Dragon Variation');
    expect(g.firstMove).toBe('e2e4');
  });
  it('searches by English, Russian and Uzbek names, ECO, variation and moves', () => {
    const fam = (q: string) => [...searchLibrary(lib, q).groups.keys()];
    expect(fam('Caro-Kann')).toContain('caro-kann');
    expect(fam('каро')).toContain('caro-kann');
    expect(fam('Karo-Kann')).toContain('caro-kann');
    expect(fam('grunfeld')).toContain('grunfeld');
    expect(fam('Сицилианская')).toContain('sicilian');
    expect(fam('najdorf')).toEqual(['sicilian']);
    // Russian spellings of variation names are search aliases (whole words only)
    expect(fam('Найдорф')).toEqual(['sicilian']);
    expect(fam('Винавер')).toContain('french');
    const eco = searchLibrary(lib, 'B90').entries.map((i) => lib.entries[i].eco);
    expect(eco.length).toBeGreaterThan(0);
    expect(eco.every((e) => e === 'B90')).toBe(true);
    const moves = searchLibrary(lib, '1. e4 c5 2. Nf3 d6').entries.map((i) => lib.entries[i]);
    expect(moves.length).toBeGreaterThan(10);
    expect(moves.every((e) => e.san.slice(0, 4).join(' ') === 'e4 c5 Nf3 d6')).toBe(true);
    expect(parseMoveQuery('Italian Game')).toBeNull();
  });
  it('builds a tree with stable ids where every entry ends on a labelled node', () => {
    const g = lib.groupById.get('italian')!;
    const t1 = buildTree(lib, g.entries, 'Italian', 'w');
    const t2 = buildTree(lib, g.entries, 'Italian', 'w');
    expect(Object.keys(t1.nodes)).toEqual(Object.keys(t2.nodes));
    const labelled = Object.values(t1.nodes).flatMap((n) => n.entries ?? []);
    expect(labelled.sort((a, b) => a - b)).toEqual([...g.entries].sort((a, b) => a - b));
    expect(leaves(t1).length).toBeGreaterThan(10);
  });
});
