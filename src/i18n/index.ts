import { useStore, getState } from '../lib/store';
import type { Opening } from '../lib/tree';
import type { PgnError, PgnWarning } from '../lib/pgn';
import { CONTENT } from './content';
import { translateLibraryLabel } from '../lib/library/variationNames';
import { ru, type Dict } from './ru';
import { uz } from './uz';

import type { Lang } from './langs';

export { LANGS, isLang, detectLang, type Lang } from './langs';
export type { Dict } from './ru';

/** To add a language: create a dictionary typed as Dict, add its code to langs.ts and register it here. */
export const DICTS: Record<Lang, Dict> = { ru, uz };

export function dict(lang: Lang): Dict {
  return DICTS[lang] ?? ru;
}

/** Current UI dictionary; components re-render immediately when the language changes. */
export function useT(): Dict {
  return dict(useStore((s) => s.settings.lang));
}

export function useLang(): Lang {
  return useStore((s) => s.settings.lang);
}

export function getT(): Dict {
  return dict(getState().settings.lang);
}

/** Translated built-in text (only for untouched built-in openings). */
export function builtinText(o: Pick<Opening, 'builtin'>, text: string | undefined, lang: Lang): string | undefined {
  if (!text || !o.builtin || lang === 'ru') return text;
  const tr = CONTENT[text]?.[lang as Exclude<Lang, 'ru'>];
  return tr ?? text;
}

export function openingName(o: Opening, lang: Lang): string {
  return builtinText(o, o.name, lang) ?? o.name;
}

export function openingDesc(o: Opening, lang: Lang): string | undefined {
  return builtinText(o, o.description, lang);
}

export function nodeComment(o: Opening, nodeId: string, lang: Lang): string | undefined {
  const text = builtinText(o, o.nodes[nodeId]?.comment, lang);
  return text ? translateLibraryLabel(text, lang) : text;
}

export function pgnErrorText(t: Dict, e: PgnError): string {
  return e.type === 'fen' ? t.pgnBadFen : t.pgnIllegalMove(e.san);
}

export function pgnWarningText(t: Dict, w: PgnWarning): string {
  return t.pgnWarnings[w.type](w.count);
}

/** Error thrown by the store while reading a backup (message is a dictionary key). */
export function storeErrorText(t: Dict, e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (m === 'errBadFormat' || m === 'errCorrupt') return t[m];
  return m;
}

/** Search matches the raw and the displayed (translated) name and description. */
export function matchesQuery(o: Opening, q: string, lang: Lang): boolean {
  const query = q.trim().toLowerCase();
  if (!query) return true;
  return [o.name, openingName(o, lang), o.description ?? '', openingDesc(o, lang) ?? ''].some((x) => x.toLowerCase().includes(query));
}
