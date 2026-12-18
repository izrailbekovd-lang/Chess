import { SEED_OPENINGS } from '../data/seed';
import { parsePgn } from './pgn';
import { flush, getState, setState } from './store';
import type { Opening } from './tree';

export function seedOpenings(): Opening[] {
  return SEED_OPENINGS.map((s) => {
    const [g] = parsePgn(s.pgn, s.side);
    const o = g.opening;
    o.name = s.name;
    o.side = s.side;
    o.description = s.description;
    o.builtin = true;
    return o;
  });
}

export function ensureSeeded() {
  if (getState().seeded) return;
  const add = seedOpenings();
  setState((s) => ({
    ...s,
    seeded: true,
    openings: { ...Object.fromEntries(add.map((o) => [o.id, o])), ...s.openings },
  }));
  flush();
}

/** Re-adds built-in openings that are missing (by name). */
export function restoreSeeds(): number {
  const existing = new Set(Object.values(getState().openings).map((o) => o.name));
  const add = seedOpenings().filter((o) => !existing.has(o.name));
  if (add.length) {
    setState((s) => ({ ...s, openings: { ...s.openings, ...Object.fromEntries(add.map((o) => [o.id, o])) } }));
  }
  return add.length;
}
