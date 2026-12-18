import { describe, expect, it } from 'vitest';
import { SEED_OPENINGS } from '../../data/seed';
import { CONTENT } from '../../i18n/content';
import { ru } from '../../i18n/ru';
import { uz } from '../../i18n/uz';
import { builtinText, openingName, nodeComment, matchesQuery, pgnErrorText } from '../../i18n';
import { parsePgn } from '../pgn';
import { seedOpenings } from '../seedLoader';

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, prefix + k + '.') : [prefix + k],
  );
}

describe('dictionaries', () => {
  it('uz has exactly the same keys as ru', () => {
    expect(keys(uz).sort()).toEqual(keys(ru).sort());
  });

  it('uz strings are non-empty, Latin script, and differ from ru', () => {
    const cyr = /[\u0400-\u04FF]/;
    for (const k of keys(uz)) {
      const get = (d: object) => k.split('.').reduce((o: any, p) => o[p], d);
      const v = get(uz);
      const sample = typeof v === 'function' ? v(2, 3, ['Nf3']) : v;
      expect(typeof sample, k).toBe('string');
      expect(sample.length, k).toBeGreaterThan(0);
      if (k !== 'locale') expect(cyr.test(sample), `${k}: ${sample}`).toBe(false);
    }
    expect(uz.yourMove(2)).not.toBe(ru.yourMove(2));
  });

  it('uses the proper Uzbek apostrophes (o‘ g‘ ma’)', () => {
    for (const k of keys(uz)) {
      const v = k.split('.').reduce((o: any, p) => o[p], uz);
      const s = typeof v === 'function' ? v(1, 1, []) : v;
      expect(/[og]'/i.test(s), `${k}: ${s}`).toBe(false);
    }
  });

  it('Russian plurals', () => {
    expect(ru.mistakesCount(1)).toBe('1 позиция с ошибками');
    expect(ru.mistakesCount(3)).toBe('3 позиции с ошибками');
    expect(ru.mistakesCount(11)).toBe('11 позиций с ошибками');
    expect(ru.variationsCount(22)).toBe('22 варианта');
    expect(ru.yourMove(5)).toContain('5 правильных продолжений');
  });
});

describe('built-in content', () => {
  it('every seed name, description and comment has an Uzbek translation', () => {
    const missing: string[] = [];
    for (const s of SEED_OPENINGS) {
      for (const text of [s.name, s.description]) if (!CONTENT[text]?.uz) missing.push(text);
      const [g] = parsePgn(s.pgn, s.side);
      for (const n of Object.values(g.opening.nodes)) if (n.comment && !CONTENT[n.comment]?.uz) missing.push(n.comment);
    }
    expect(missing).toEqual([]);
  });

  it('translates only untouched built-in text, never user text', () => {
    const [o] = seedOpenings();
    expect(openingName(o, 'uz')).toBe('Italyan partiyasi');
    expect(openingName(o, 'ru')).toBe('Итальянская партия');
    const withComment = Object.values(o.nodes).find((n) => n.comment)!;
    expect(nodeComment(o, withComment.id, 'uz')).not.toBe(withComment.comment);
    // user renamed / edited -> shown as is
    expect(openingName({ ...o, name: 'Моя итальянка' }, 'uz')).toBe('Моя итальянка');
    // a user opening that happens to use the same name is not built-in -> untouched
    expect(openingName({ ...o, builtin: false }, 'uz')).toBe('Итальянская партия');
    expect(builtinText(o, 'Мой комментарий', 'uz')).toBe('Мой комментарий');
  });

  it('search finds openings by both original and translated names', () => {
    const [o] = seedOpenings();
    expect(matchesQuery(o, 'italyan', 'uz')).toBe(true);
    expect(matchesQuery(o, 'итальян', 'uz')).toBe(true);
    expect(matchesQuery(o, 'sitsiliya', 'uz')).toBe(false);
  });

  it('PGN errors are rendered in the chosen language', () => {
    const [g] = parsePgn('1. e4 Ke5 *');
    expect(pgnErrorText(ru, g.errors[0])).toBe('недопустимый ход «Ke5»');
    expect(pgnErrorText(uz, g.errors[0])).toBe('noto‘g‘ri yurish «Ke5»');
  });
});
