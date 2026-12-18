/**
 * Translation of Lichess variation names ("Najdorf Variation, English Attack") into Russian and Uzbek.
 *
 * A name is split into comma-separated segments. Each segment is read as
 *   [adjectives] [names / nouns] HEAD [Accepted | Declined]
 * and rebuilt with Russian word order and agreement ("Вариант Найдорфа", "Классическая защита",
 * "Гамбит Смита — Морры (принятый)") or Uzbek ("Najdorf varianti", "Klassik himoya").
 * Only words found in the dictionary (`variationDict.ts`) are translated: a segment with an unknown
 * word stays in English, so nothing is invented.
 */
import { FAMILY_NAMES } from './popular';
import { VARIATION_DICT, VARIATION_PHRASES, type Word } from './variationDict';

export type VLang = 'ru' | 'uz';
type Gender = 'm' | 'f' | 'n';

const HARD = 'гкхжшчщ';

/** Russian adjective in the given gender, from its masculine form. */
export function adjForm(m: string, g: Gender): string {
  if (g === 'm') return m;
  const [stem, end] = [m.slice(0, -2), m.slice(-2)];
  if (end === 'ый' || end === 'ой') return stem + (g === 'f' ? 'ая' : 'ое');
  if (end === 'ий') {
    const hard = HARD.includes(stem.slice(-1));
    if (hard) return stem + (g === 'f' ? 'ая' : stem.slice(-1) === 'к' || stem.slice(-1) === 'г' || stem.slice(-1) === 'х' ? 'ое' : 'ее');
    return stem + (g === 'f' ? 'яя' : 'ее');
  }
  return m;
}

/** Genitive of a Russian (male) surname or a word given in the nominative. */
export function genitive(nom: string): string {
  return nom
    .split(' — ')
    .map((part) =>
      part
        .split(' ')
        .map((w) => {
          const last = w.slice(-1);
          const two = w.slice(-2);
          if (two === 'ий' || two === 'ый' || two === 'ой') return w.slice(0, -2) + 'ого';
          if (/[бвгджзклмнпрстфхцчшщ]/.test(last)) return w + 'а';
          if (last === 'й' || last === 'ь') return w.slice(0, -1) + 'я';
          if (last === 'а') return w.slice(0, -1) + (HARD.includes(w.slice(-2, -1)) ? 'и' : 'ы');
          if (last === 'я') return w.slice(0, -1) + 'и';
          return w; // -о, -е, -и, -у, -э, -ю: not declined
        })
        .join(' '),
    )
    .join(' — ');
}

interface Token {
  w: Word;
  text: string;
}

const MAX_KEY = 4;

function tokenize(seg: string): Token[] | null {
  const words = seg.split(/\s+/).filter(Boolean);
  const out: Token[] = [];
  for (let i = 0; i < words.length; ) {
    let found = false;
    for (let n = Math.min(MAX_KEY, words.length - i); n >= 1; n--) {
      const key = words.slice(i, i + n).join(' ');
      const w = VARIATION_DICT[key] ?? hyphenName(key) ?? possessive(key);
      if (w) {
        out.push({ w, text: key });
        i += n;
        found = true;
        break;
      }
    }
    if (!found) return null;
  }
  return out;
}

/** "Simagin's" → the name Simagin (the Russian genitive expresses the possessive). */
function possessive(key: string): Word | undefined {
  const m = key.match(/^(.+)['’]s$/);
  const w = m ? VARIATION_DICT[m[1]] ?? hyphenName(m[1]) : undefined;
  return w?.k === 'name' ? { ...w, uz: m![1] } : undefined;
}

/** "Richter-Rauzer" → a name built from two known names. */
function hyphenName(key: string): Word | undefined {
  if (!key.includes('-') || key.includes(' ')) return undefined;
  // "Anti-Alapin" → «анти-Алапин» (not declined)
  const anti = key.match(/^Anti-(.+)$/);
  if (anti) {
    const base = VARIATION_DICT[anti[1]];
    if (base?.k === 'name') return { k: 'name', ru: `анти-${base.ru}`, gen: `анти-${base.ru}`, uz: key };
    return undefined;
  }
  const parts = key.split('-').map((p) => VARIATION_DICT[p]);
  if (parts.some((p) => !p || p.k !== 'name')) return undefined;
  const names = parts as Extract<Word, { k: 'name' }>[];
  return {
    k: 'name',
    ru: names.map((p) => p.ru).join(' — '),
    gen: names.map((p) => p.gen ?? genitive(p.ru)).join(' — '),
    uz: key,
  };
}

/** Capital first letter, except when the text starts with a move ("g3 bilan"). */
const cap = (s: string) => (!s || /^[a-h][1-8x]|^\.\./.test(s) ? s : s[0].toUpperCase() + s.slice(1));

/** One segment ("Najdorf Variation"), or null when it cannot be translated reliably. */
export function translateSegment(seg: string, lang: VLang): string | null {
  const phrase = VARIATION_PHRASES[seg];
  if (phrase) return phrase[lang];
  // "with g3", "with .. d6": a move added to the name
  const withMove = seg.match(/^with ((?:\.\. )?[a-hNBRQKx1-8O=+-]+)$/);
  if (withMove) return lang === 'ru' ? `с ${withMove[1]}` : `${withMove[1]} bilan`;
  // "Bd3 Line": a move with a head word
  const moveHead = seg.match(/^([a-hNBRQK][a-h1-8x]*[1-8]) (\S+)$/);
  const mh = moveHead ? VARIATION_DICT[moveHead[2]] : undefined;
  if (moveHead && mh?.k === 'head') return lang === 'ru' ? `${mh.ru} с ${moveHead[1]}` : `${moveHead[1]} ${mh.uzPoss}`;
  const toks = tokenize(seg);
  if (!toks || !toks.length) return null;

  // optional trailing status (Accepted / Declined)
  let status: Extract<Word, { k: 'status' }> | undefined;
  if (toks[toks.length - 1].w.k === 'status') status = toks.pop()!.w as Extract<Word, { k: 'status' }>;
  if (!toks.length) return null;

  const lastTok = toks[toks.length - 1];
  const head = lastTok.w.k === 'head' ? (toks.pop()!.w as Extract<Word, { k: 'head' }>) : undefined;
  // without a head word the last token must be a noun or name ("Accelerated Dragon")
  const nounTok = !head && (lastTok.w.k === 'noun' || lastTok.w.k === 'name') ? toks.pop()! : undefined;
  if (!head && !nounTok) return null;

  const adjs: Extract<Word, { k: 'adj' }>[] = [];
  const names: Token[] = [];
  for (const t of toks) {
    if (t.w.k === 'adj') {
      if (names.length) return null; // adjective after a name: unusual order, keep the original
      adjs.push(t.w);
    } else if (t.w.k === 'name' || t.w.k === 'noun') names.push(t);
    else return null;
  }
  const ruOf = (t: Token) => (t.w as NameLike).ru;
  const uzOf = (t: Token) => (t.w as NameLike).uz ?? (t.w.k === 'name' ? t.text : undefined);

  if (lang === 'ru') {
    const nw = nounTok?.w as NameLike | undefined;
    const g: Gender = head ? head.g : nw && nw.k === 'noun' ? nw.g : 'm';
    const core = head ? head.ru : ruOf(nounTok!);
    const adjText = adjs.map((a) => (a.forms ? a.forms[g] : adjForm(a.ru, g)));
    const genText = names.map((t) => (t.w as NameLike).gen ?? genitive(ruOf(t)));
    let out = [...adjText, core, ...genText].join(' ');
    if (status) out += ` (${status.fixed ? status.ru : adjForm(status.ru, g)})`;
    return out;
  }

  // Uzbek: adjectives and names come first; a head after a name takes the possessive suffix
  const parts: string[] = adjs.map((a) => a.uz);
  // a noun-like adjective (Exchange → almashinuv) also needs the possessive head
  const poss = names.length > 0 || adjs.some((a) => a.uzNoun);
  for (const t of names) {
    const u = uzOf(t);
    if (!u) return null;
    parts.push(u);
  }
  if (head) parts.push(poss ? head.uzPoss : head.uz);
  else {
    const u = uzOf(nounTok!);
    if (!u) return null;
    parts.push(u);
  }
  let out = parts.join(' ');
  if (status) out += ` (${status.uz})`;
  return out;
}

type NameLike = Extract<Word, { k: 'name' | 'noun' }>;

/** Full variation part ("Najdorf Variation, English Attack"); unknown segments stay as they are. */
export function translateVariation(variation: string, lang: VLang): string {
  if (!variation) return variation;
  return variation
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => {
      const tr = translateSegment(s, lang);
      return tr === null ? s : i === 0 ? cap(tr) : tr;
    })
    .join(', ');
}

/** Share of segments that translate (for tests and reports). */
export function coverage(variations: string[], lang: VLang): { total: number; translated: number; missing: Map<string, number> } {
  let total = 0;
  let translated = 0;
  const missing = new Map<string, number>();
  for (const v of variations) {
    for (const s of v.split(',').map((x) => x.trim()).filter(Boolean)) {
      total++;
      if (translateSegment(s, lang) !== null) translated++;
      else missing.set(s, (missing.get(s) ?? 0) + 1);
    }
  }
  return { total, translated, missing };
}

/** "Sicilian Defense: Najdorf Variation" in the given language (family and variation translated). */
export function translateOpeningName(name: string, lang: VLang): string | null {
  const family = name.split(':')[0].split(',')[0].trim();
  const tr = FAMILY_NAMES[family]?.[lang];
  if (!tr) return null;
  const rest = name.slice(family.length).replace(/^[:,]\s*/, '');
  return rest ? `${tr}: ${translateVariation(rest, lang)}` : tr;
}

/**
 * Library node labels look like "B90 Sicilian Defense: Najdorf Variation / B90 …". They are generated
 * from the data (also when a line is copied into the repertoire), so they are shown translated.
 * Anything else — the user's own comments — is returned unchanged.
 */
export function translateLibraryLabel(text: string, lang: VLang): string {
  const parts = text.split(' / ');
  const out: string[] = [];
  for (const p of parts) {
    const m = p.match(/^([A-E]\d\d) (.+)$/);
    const tr = m ? translateOpeningName(m[2], lang) : null;
    if (!tr) return text;
    out.push(`${m![1]} ${tr}`);
  }
  return out.join(' / ');
}
