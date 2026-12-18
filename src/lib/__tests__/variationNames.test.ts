import { describe, expect, it } from 'vitest';
import raw from '../../data/openings.json';
import { buildLibrary, searchLibrary } from '../library';
import { adjForm, coverage, genitive, translateLibraryLabel, translateVariation } from '../library/variationNames';

const lib = buildLibrary(raw as never);

describe('variation names in Russian and Uzbek', () => {
  it('declines surnames and agrees adjectives', () => {
    expect(genitive('Найдорф')).toBe('Найдорфа');
    expect(genitive('Кизерицкий')).toBe('Кизерицкого');
    expect(genitive('Капабланка')).toBe('Капабланки');
    expect(genitive('Морра')).toBe('Морры');
    expect(genitive('Россолимо')).toBe('Россолимо');
    expect(genitive('Рихтер — Раузер')).toBe('Рихтера — Раузера');
    expect(adjForm('классический', 'f')).toBe('классическая');
    expect(adjForm('открытый', 'n')).toBe('открытое');
    expect(adjForm('ранний', 'f')).toBe('ранняя');
  });
  it('translates typical names', () => {
    const cases: [string, string, string][] = [
      ['Najdorf Variation, English Attack', 'Вариант Найдорфа, английская атака', 'Najdorf varianti, ingliz hujumi'],
      ['Exchange Variation', 'Разменный вариант', 'Almashinuv varianti'],
      ['Classical Defense', 'Классическая защита', 'Klassik himoya'],
      ['Budapest Gambit Accepted', 'Будапештский гамбит (принятый)', 'Budapesht gambiti (qabul qilingan)'],
      ['Richter-Rauzer Variation', 'Вариант Рихтера — Раузера', 'Richter-Rauzer varianti'],
      ['Max Lange Attack', 'Атака Макса Ланге', 'Max Lange hujumi'],
      ["Simagin's Variation", 'Вариант Симагина', 'Simagin varianti'],
      ['Two Knights Defense', 'Защита двух коней', 'Ikki ot himoyasi'],
      ['with g3', 'С g3', 'g3 bilan'],
    ];
    for (const [en, ru, uz] of cases) {
      expect(translateVariation(en, 'ru')).toBe(ru);
      expect(translateVariation(en, 'uz')).toBe(uz);
    }
  });
  it('keeps unknown words in English instead of guessing', () => {
    expect(translateVariation('Fingerslip Variation', 'ru')).toBe('Fingerslip Variation');
    expect(translateVariation('Classical Variation, Fingerslip Variation', 'ru')).toBe('Классический вариант, Fingerslip Variation');
  });
  it('covers most of the library', () => {
    const vars = lib.entries.map((e) => e.variation).filter(Boolean);
    for (const lang of ['ru', 'uz'] as const) {
      const c = coverage(vars, lang);
      expect(c.translated / c.total).toBeGreaterThan(0.9);
    }
  });
  it('translates library labels but not user comments', () => {
    expect(translateLibraryLabel('B90 Sicilian Defense: Najdorf Variation', 'ru')).toBe('B90 Сицилианская защита: Вариант Найдорфа');
    expect(translateLibraryLabel('Мой план: атака на королевском фланге', 'ru')).toBe('Мой план: атака на королевском фланге');
    expect(translateLibraryLabel('B90 something I wrote', 'ru')).toBe('B90 something I wrote');
  });
  it('finds variations by their Russian name', () => {
    const r = searchLibrary(lib, 'вариант Найдорфа');
    expect(r.entries.length).toBeGreaterThan(0);
    expect(r.entries.every((i) => lib.entries[i].name.includes('Najdorf'))).toBe(true);
  });
});
