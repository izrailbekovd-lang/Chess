import { describe, expect, it } from 'vitest';
import { DAY, isDue, isLearned, isWeak, LADDER, mergeCards, migrateCard, review } from '../srs';

describe('srs ladder 1/3/7/14/30', () => {
  it('climbs the ladder on clean answers and keeps growing after 30 days', () => {
    let c = review(undefined, 'good', 0);
    const seen: number[] = [c.interval];
    for (let i = 0; i < 5; i++) {
      c = review(c, 'good', 0);
      seen.push(c.interval);
    }
    expect(seen).toEqual([...LADDER, 60]);
    expect(c.due).toBe(60 * DAY);
  });
  it('learned after three clean answers in a row (7-day step)', () => {
    let c = review(undefined, 'good', 0);
    c = review(c, 'good', 0);
    expect(isLearned(c)).toBe(false);
    c = review(c, 'good', 0);
    expect(c.interval).toBe(7);
    expect(isLearned(c)).toBe(true);
  });
  it('a hint steps back, a mistake restarts and makes the card due now', () => {
    let c = review(review(review(undefined, 'good', 0), 'good', 0), 'good', 0); // 7 days
    c = review(c, 'hint', 0);
    expect(c.interval).toBe(3);
    expect(c.hints).toBe(1);
    expect(isWeak(c)).toBe(true);
    c = review(c, 'fail', 1000);
    expect(c.interval).toBe(0);
    expect(c.step).toBe(0);
    expect(c.errors).toBe(1);
    expect(isDue(c, 1000)).toBe(true);
    expect(isLearned(c)).toBe(false);
    // two clean answers fix a weak position
    c = review(review(c, 'good', 2000), 'good', 3000);
    expect(isWeak(c)).toBe(false);
  });
  it('migrates cards of the first version', () => {
    const c = migrateCard({ due: 5, interval: 8.5, ease: 2.6, reps: 3, lapses: 2, streak: 3, seen: 9, correct: 6, last: 'good', lastReviewed: 4 });
    expect(c.step).toBe(3);
    expect(c.errors).toBe(2);
    expect(c.correct).toBe(6);
    expect(c.lastGrade).toBe('good');
    const m = mergeCards(c, { ...c, step: 1, seen: 1, lastReviewed: 10, lastGrade: 'fail' });
    expect(m.step).toBe(1);
    expect(m.seen).toBe(10);
    expect(m.lastGrade).toBe('fail');
  });
});
