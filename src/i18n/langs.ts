/** Language codes (kept free of imports so the store can use them). */
export const LANG_CODES = ['ru', 'uz'] as const;
export type Lang = (typeof LANG_CODES)[number];

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'uz', label: 'O‘zbekcha', short: 'UZ' },
];

export function isLang(x: unknown): x is Lang {
  return typeof x === 'string' && (LANG_CODES as readonly string[]).includes(x);
}

export function detectLang(): Lang {
  const nav = typeof navigator !== 'undefined' ? (navigator.language ?? '').toLowerCase() : '';
  return nav.startsWith('uz') ? 'uz' : 'ru';
}
