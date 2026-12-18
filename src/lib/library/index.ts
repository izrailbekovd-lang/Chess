import { useEffect, useState } from 'react';
import { addMove, createOpening, type Opening, type Side } from '../tree';
import { FAMILY_NAMES, POPULAR, VARIATION_ALIASES_RU } from './popular';
import { translateVariation } from './variationNames';

export { translateVariation, translateLibraryLabel, translateOpeningName } from './variationNames';

const ALIAS_KEYS = Object.keys(VARIATION_ALIASES_RU).map((k) => [k, new RegExp(`(^|[^\\p{L}])${k}($|[^\\p{L}])`, 'u')] as const);

/** One record of the Lichess chess-openings data set. */
export interface LibEntry {
  idx: number;
  eco: string;
  /** full name, e.g. "Sicilian Defense: Najdorf Variation, English Attack" */
  name: string;
  family: string;
  /** part after the family name ("" for the family's own entry) */
  variation: string;
  /** first-level variation name, used to group entries on the family page */
  branch: string;
  san: string[];
  uci: string[];
  /** position key of the final position (used to detect transpositions) */
  key: string;
  parent: number;
  children: number[];
}

/** An opening shown in the library: either a single Lichess family or a popular group of families. */
export interface LibGroup {
  id: string;
  families: string[];
  popular: boolean;
  /** side from the popular collection (white openings / black defences), undefined otherwise */
  side?: Side;
  entries: number[];
  ecoMin: string;
  ecoMax: string;
  /** most common first move in UCI */
  firstMove: string;
}

export interface Library {
  source: string;
  commit: string;
  license: string;
  entries: LibEntry[];
  groups: LibGroup[];
  groupById: Map<string, LibGroup>;
  groupOfFamily: Map<string, LibGroup>;
  haystack: string[];
}

type RawEntry = [string, string, string, string, string, number];
interface RawData {
  source: string;
  commit: string;
  license: string;
  count: number;
  entries: RawEntry[];
}

export function familyOf(name: string): string {
  return name.split(':')[0].split(',')[0].trim();
}

export function slug(s: string): string {
  return normalizeText(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** lower case without diacritics (Grünfeld → grunfeld, Réti → reti), ё → е */
export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ё/g, 'е').replace(/[’‘ʻʼ`]/g, "'");
}

export function buildLibrary(raw: RawData): Library {
  const entries: LibEntry[] = raw.entries.map(([eco, name, san, uci, key, parent], idx) => {
    const family = familyOf(name);
    const rest = name.slice(family.length).replace(/^[:,]\s*/, '');
    return {
      idx,
      eco,
      name,
      family,
      variation: rest,
      branch: rest.split(',')[0].trim(),
      san: san.split(' '),
      uci: uci.split(' '),
      key,
      parent,
      children: [],
    };
  });
  for (const e of entries) if (e.parent >= 0) entries[e.parent].children.push(e.idx);

  const byFamily = new Map<string, number[]>();
  for (const e of entries) {
    const list = byFamily.get(e.family);
    if (list) list.push(e.idx);
    else byFamily.set(e.family, [e.idx]);
  }

  const make = (id: string, families: string[], popular: boolean, side?: Side): LibGroup => {
    const ids = families.flatMap((f) => byFamily.get(f) ?? []);
    const ecos = ids.map((i) => entries[i].eco).sort();
    const firstCount = new Map<string, number>();
    for (const i of ids) firstCount.set(entries[i].uci[0], (firstCount.get(entries[i].uci[0]) ?? 0) + 1);
    const firstMove = [...firstCount].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    // shorter lines first, then by name
    ids.sort((a, b) => entries[a].san.length - entries[b].san.length || entries[a].name.localeCompare(entries[b].name));
    return { id, families, popular, side, entries: ids, ecoMin: ecos[0] ?? '', ecoMax: ecos.at(-1) ?? '', firstMove };
  };

  const groups: LibGroup[] = [];
  const covered = new Set<string>();
  for (const p of POPULAR) {
    const fams = p.families.filter((f) => byFamily.has(f));
    if (!fams.length) continue;
    fams.forEach((f) => covered.add(f));
    groups.push(make(p.id, fams, true, p.side));
  }
  for (const f of [...byFamily.keys()].sort((a, b) => a.localeCompare(b))) {
    if (!covered.has(f)) groups.push(make(slug(f), [f], false));
  }
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const groupOfFamily = new Map<string, LibGroup>();
  for (const g of groups) for (const f of g.families) groupOfFamily.set(f, g);

  const haystack = entries.map((e) => {
    const tr = FAMILY_NAMES[e.family];
    const aliases = ALIAS_KEYS.filter(([, re]) => re.test(e.name)).map(([k]) => VARIATION_ALIASES_RU[k]);
    const vr = e.variation ? [translateVariation(e.variation, 'ru'), translateVariation(e.variation, 'uz')] : [];
    return normalizeText([e.name, tr?.ru ?? '', tr?.uz ?? '', e.eco, ...vr, ...aliases].join(' | '));
  });

  return { source: raw.source, commit: raw.commit, license: raw.license, entries, groups, groupById, groupOfFamily, haystack };
}

// ---- lazy loading (the data is a separate chunk, precached by the service worker for offline use) ----

let cache: Library | null = null;
let pending: Promise<Library> | null = null;

export function loadLibrary(): Promise<Library> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = import('../../data/openings.json').then((m) => {
      cache = buildLibrary((m.default ?? m) as unknown as RawData);
      return cache;
    });
  }
  return pending;
}

export function getLoadedLibrary(): Library | null {
  return cache;
}

export function useLibrary(): Library | null {
  const [lib, setLib] = useState<Library | null>(cache);
  useEffect(() => {
    if (lib) return;
    let alive = true;
    loadLibrary().then((l) => alive && setLib(l));
    return () => {
      alive = false;
    };
  }, [lib]);
  return lib;
}

// ---- names ----

export type NameLang = 'ru' | 'uz' | 'en';

/** Translated family name if a reliable one is known, otherwise the original. */
export function familyName(family: string, lang: NameLang): string {
  if (lang === 'en') return family;
  return FAMILY_NAMES[family]?.[lang] ?? family;
}

/** Variation part of an entry in the given language (unknown parts stay in English). */
export function variationName(e: LibEntry, lang: NameLang): string {
  return lang === 'en' ? e.variation : translateVariation(e.variation, lang);
}

export function hasTranslation(family: string, lang: NameLang): boolean {
  return lang !== 'en' && !!FAMILY_NAMES[family]?.[lang];
}

export function groupTitle(g: LibGroup, lang: NameLang): string {
  return familyName(g.families[0], lang);
}

export function ecoRange(g: LibGroup): string {
  return g.ecoMin === g.ecoMax ? g.ecoMin : `${g.ecoMin}–${g.ecoMax}`;
}

// ---- search & filters ----

export type FirstMoveFilter = 'e2e4' | 'd2d4' | 'c2c4' | 'g1f3' | 'other';

export function matchesFirstMove(g: LibGroup, f: FirstMoveFilter): boolean {
  if (f === 'other') return !['e2e4', 'd2d4', 'c2c4', 'g1f3'].includes(g.firstMove);
  return g.firstMove === f;
}

const SAN_RE = /^(o-o(-o)?|[kqrbn]?[a-h]?[1-8]?x?[a-h][1-8](=?[qrbn])?)[+#]?$/;

/** Turns "1. e4 c5 2.Nf3" into ['e4','c5','nf3']; returns null if the query is not a move list. */
export function parseMoveQuery(q: string): string[] | null {
  const tokens = q
    .toLowerCase()
    .replace(/\d+\.+/g, ' ')
    .replace(/0-0-0/g, 'o-o-o')
    .replace(/0-0/g, 'o-o')
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!tokens.length) return null;
  return tokens.every((t) => SAN_RE.test(t)) ? tokens.map((t) => t.replace(/[+#]$/, '')) : null;
}

export interface SearchResult {
  entries: number[];
  /** matching entry count per group id */
  groups: Map<string, number>;
}

/** Search by name (English and translated), ECO code, variation name or move sequence. */
export function searchLibrary(lib: Library, query: string): SearchResult {
  const q = normalizeText(query.trim());
  const out: number[] = [];
  if (q) {
    const moves = parseMoveQuery(q);
    const eco = /^[a-e]\d{0,2}$/.test(q) ? q.toUpperCase() : null;
    const words = q.split(/\s+/).filter(Boolean);
    for (const e of lib.entries) {
      let ok = false;
      if (eco && e.eco.startsWith(eco)) ok = true;
      else if (moves && moves.length <= e.san.length && moves.every((m, i) => e.san[i].toLowerCase().replace(/[+#]$/, '') === m)) ok = true;
      else if (words.every((w) => lib.haystack[e.idx].includes(w))) ok = true;
      if (ok) out.push(e.idx);
    }
  }
  const groups = new Map<string, number>();
  for (const i of out) {
    const g = lib.groupOfFamily.get(lib.entries[i].family)!;
    groups.set(g.id, (groups.get(g.id) ?? 0) + 1);
  }
  return { entries: out, groups };
}

// ---- trees ----

/** Builds a move tree (trie) from library entries; the node where an entry ends gets its ECO and name as a comment. */
export function buildTree(lib: Library, entryIds: number[], name: string, side: Side, id = 'library'): Opening {
  const o = createOpening(name, side);
  o.id = id;
  o.library = true;
  // entries come sorted shortest first, so parent lines are inserted first and stay the main line
  const sorted = [...entryIds].sort((a, b) => lib.entries[a].san.length - lib.entries[b].san.length || a - b);
  for (const i of sorted) {
    const e = lib.entries[i];
    let cur = o.rootId;
    for (const san of e.san) {
      const next = addMove(o, cur, san);
      if (!next) break;
      cur = next;
    }
    const n = o.nodes[cur];
    const label = `${e.eco} ${e.name}`;
    if (!n.comment) n.comment = label;
    else if (!n.comment.includes(label)) n.comment += ` / ${label}`;
    n.entries = [...(n.entries ?? []), i];
  }
  return stableIds(o);
}

/** Renames nodes to ids that depend only on the tree shape, so links (e.g. a chosen variation) survive a rebuild. */
function stableIds(o: Opening): Opening {
  const map = new Map<string, string>();
  const order: string[] = [];
  const stack = [o.rootId];
  while (stack.length) {
    const id = stack.pop()!;
    map.set(id, `k${order.length}`);
    order.push(id);
    stack.push(...[...o.nodes[id].children].reverse());
  }
  const nodes: Opening['nodes'] = {};
  for (const id of order) {
    const n = o.nodes[id];
    const nid = map.get(id)!;
    nodes[nid] = { ...n, id: nid, parent: n.parent ? map.get(n.parent)! : null, children: n.children.map((c) => map.get(c)!) };
  }
  return { ...o, rootId: map.get(o.rootId)!, nodes };
}

/** Ids of the entries of a group, optionally only one branch (first-level variation). */
export function groupEntries(lib: Library, g: LibGroup, branch?: string): number[] {
  if (!branch) return g.entries;
  return g.entries.filter((i) => `${lib.entries[i].family}|${lib.entries[i].branch}` === branch);
}

export interface Branch {
  id: string;
  family: string;
  name: string;
  entries: number[];
}

/** Entries grouped by family and first-level variation name, in data order. */
export function groupBranches(lib: Library, g: LibGroup): Branch[] {
  const map = new Map<string, Branch>();
  for (const i of g.entries) {
    const e = lib.entries[i];
    const id = `${e.family}|${e.branch}`;
    let b = map.get(id);
    if (!b) {
      b = { id, family: e.family, name: e.branch, entries: [] };
      map.set(id, b);
    }
    b.entries.push(i);
  }
  return [...map.values()].sort((a, b) => (a.family === b.family ? (a.name ? 1 : 0) - (b.name ? 1 : 0) || a.name.localeCompare(b.name) : g.families.indexOf(a.family) - g.families.indexOf(b.family)));
}

/** Short move text "1. e4 c5 2. Nf3" */
export function movesText(san: string[]): string {
  return san.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(' ');
}
