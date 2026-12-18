import type { SessionRecord } from './store';

/** Local calendar day as YYYY-MM-DD */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Share of positions answered correctly on the first try without hints, 0..100, or null without data. */
export function accuracyOf(history: SessionRecord[]): number | null {
  let total = 0;
  let correct = 0;
  for (const h of history) {
    total += h.total;
    correct += h.correct;
  }
  return total ? Math.round((correct / total) * 100) : null;
}

/** Consecutive days with at least one answered position, ending today (or yesterday if not trained yet today). */
export function streakDays(history: SessionRecord[], now = Date.now()): number {
  const days = new Set(history.filter((h) => h.total > 0).map((h) => dayKey(h.date)));
  let n = 0;
  const d = new Date(now);
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d.getTime()))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export interface Bucket {
  key: string;
  start: number;
  total: number;
  correct: number;
  mistakes: number;
  hints: number;
  /** null when nothing was trained in this period */
  accuracy: number | null;
}

/** Accuracy per day (last `count` days) or per week (last `count` weeks, weeks start on Monday). */
export function buckets(history: SessionRecord[], unit: 'day' | 'week', count: number, now = Date.now()): Bucket[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (unit === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const out: Bucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(start);
    d.setDate(d.getDate() - i * (unit === 'week' ? 7 : 1));
    out.push({ key: dayKey(d.getTime()), start: d.getTime(), total: 0, correct: 0, mistakes: 0, hints: 0, accuracy: null });
  }
  for (const h of history) {
    for (let i = out.length - 1; i >= 0; i--) {
      if (h.date >= out[i].start) {
        const next = i + 1 < out.length ? out[i + 1].start : Infinity;
        if (h.date < next) {
          out[i].total += h.total;
          out[i].correct += h.correct;
          out[i].mistakes += h.mistakes;
          out[i].hints += h.hints;
        }
        break;
      }
    }
  }
  for (const b of out) b.accuracy = b.total ? Math.round((b.correct / b.total) * 100) : null;
  return out;
}
