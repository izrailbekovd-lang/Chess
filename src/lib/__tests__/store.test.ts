import { describe, expect, it } from 'vitest';
import { positionKey } from '../chess/position';
import { parsePgn } from '../pgn';
import { review } from '../srs';
import { exportBackup, getState, importBackup, normalize, replaceState, emptyState } from '../store';

function v1State() {
  // the same position after 1. d4 Nf6 2. c4 e6 and 1. c4 e6 2. d4 Nf6 in two openings of the first version
  const [a] = parsePgn('[Event "A"]\n\n1. d4 Nf6 2. c4 e6 3. Nc3 *', 'w');
  const [b] = parsePgn('[Event "B"]\n\n1. c4 e6 2. d4 Nf6 3. Nf3 *', 'w');
  const oa = a.opening;
  const ob = b.opening;
  const leafParent = (o: typeof oa) => {
    let cur = o.rootId;
    for (let i = 0; i < 4; i++) cur = o.nodes[cur].children[0];
    return cur;
  };
  const na = leafParent(oa);
  const nb = leafParent(ob);
  const old = (seen: number, interval: number, lapses: number) => ({ due: 1, interval, ease: 2.5, reps: 1, lapses, streak: 1, seen, correct: seen - lapses, last: 'good', lastReviewed: seen });
  return {
    version: 1,
    openings: { [oa.id]: oa, [ob.id]: ob },
    cards: { [`${oa.id}:${na}`]: old(3, 3, 1), [`${ob.id}:${nb}`]: old(4, 7, 0), [`${oa.id}:${oa.rootId}`]: old(2, 1, 0) },
    history: [{ id: 'h1', date: 1000, openingId: oa.id, openingName: 'A', mode: 'opening', total: 4, correct: 3, hints: 1, mistakes: 1 }],
    settings: { theme: 'dark', boardTheme: 'green', showCoords: true, showDests: true, animations: true, sound: false },
    seeded: true,
    fen: oa.nodes[na].fen,
  };
}

describe('storage migration v1 → v2', () => {
  it('keeps openings, settings and history, and merges cards of the same position', () => {
    const v1 = v1State();
    const st = normalize(v1);
    expect(st.version).toBe(2);
    expect(Object.keys(st.openings)).toEqual(Object.keys(v1.openings));
    expect(st.settings.theme).toBe('dark');
    expect(st.settings.boardTheme).toBe('green');
    expect(st.settings.newPerDay).toBe(10);
    expect(st.history[0].mode).toBe('line');
    expect(st.history[0].source).toBe('rep');
    // existing users skip onboarding
    expect(st.profile.onboarded).toBe(true);
    const shared = st.cards[`w|${positionKey(v1.fen)}`];
    expect(shared.seen).toBe(7);
    expect(shared.errors).toBe(1);
    expect(shared.step).toBe(2); // the weaker of the two (3 days)
    expect(Object.keys(st.cards)).toHaveLength(2);
  });
  it('rejects files that are not backups', () => {
    expect(() => normalize({ foo: 1 })).toThrow('errBadFormat');
    expect(() => normalize({ openings: { x: { id: 'x' } } })).toThrow('errCorrupt');
  });
  it('a new install starts with onboarding', () => {
    expect(emptyState().profile.onboarded).toBe(false);
  });
});

describe('backup', () => {
  it('round-trips everything and keeps the device language', () => {
    replaceState({ ...normalize(v1State()), library: { favorites: ['sicilian'], recent: ['italian'] } });
    const key = Object.keys(getState().cards)[0];
    replaceState({ ...getState(), cards: { ...getState().cards, [key]: review(getState().cards[key], 'fail', 5) } });
    const text = exportBackup();
    const before = getState();
    replaceState({ ...emptyState(), settings: { ...emptyState().settings, lang: 'uz' } });
    const restored = importBackup(text);
    expect(restored.openings).toEqual(before.openings);
    expect(restored.cards).toEqual(before.cards);
    expect(restored.history).toEqual(before.history);
    expect(restored.library).toEqual({ favorites: ['sicilian'], recent: ['italian'] });
    expect(restored.settings.lang).toBe('uz');
    expect(() => importBackup('{"hello": 1}')).toThrow();
  });
});
