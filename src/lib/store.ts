import { useSyncExternalStore } from 'react';
import { positionKey } from './chess/position';
import type { Opening, Side } from './tree';
import { turnOf } from './tree';
import type { Card, Grade } from './srs';
import { mergeCards, migrateCard, review } from './srs';
import { detectLang, isLang, type Lang } from '../i18n/langs';

/**
 * User data (repertoire, progress, history, settings) is kept in localStorage under one key.
 * The opening library is static data shipped with the app and cached by the service worker,
 * so it is never stored here and never mixed with user data.
 */

export type ThemeMode = 'dark' | 'light' | 'system';
export type BoardTheme = 'brown' | 'green' | 'blue' | 'gray';
export type Level = 'beginner' | 'amateur' | 'advanced';

export interface Settings {
  theme: ThemeMode;
  boardTheme: BoardTheme;
  showCoords: boolean;
  showDests: boolean;
  animations: boolean;
  sound: boolean;
  lang: Lang;
  /** new repertoire positions introduced per day in "training for today" */
  newPerDay: number;
}

export type TrainMode = 'line' | 'today' | 'mistakes' | 'quick' | 'memory' | 'random';

export interface SessionRecord {
  id: string;
  date: number;
  mode: TrainMode;
  /** rep = own repertoire (updates spaced repetition), lib = opening library (statistics only) */
  source: 'rep' | 'lib';
  side?: Side;
  openingId?: string;
  openingName?: string;
  total: number;
  correct: number;
  hints: number;
  mistakes: number;
}

export interface AppState {
  version: 2;
  /** the repertoire: the user's own opening trees */
  openings: Record<string, Opening>;
  /** spaced repetition cards keyed by `${side}|${positionKey}` */
  cards: Record<string, Card>;
  history: SessionRecord[];
  settings: Settings;
  seeded: boolean;
  profile: { level?: Level; onboarded: boolean };
  library: { favorites: string[]; recent: string[] };
  lastTraining?: { path: string; label: string; at: number };
}

export const STORAGE_KEY = 'debutatlas:v2';
/** storage key of the first version; it is read once for migration and left untouched as a fallback copy */
export const LEGACY_KEY = 'chess-openings-trainer:v1';

export const defaultSettings: Settings = {
  theme: 'system',
  boardTheme: 'brown',
  showCoords: true,
  showDests: true,
  animations: true,
  sound: true,
  lang: detectLang(),
  newPerDay: 10,
};

export function emptyState(): AppState {
  return {
    version: 2,
    openings: {},
    cards: {},
    history: [],
    settings: { ...defaultSettings },
    seeded: false,
    profile: { onboarded: false },
    library: { favorites: [], recent: [] },
  };
}

function normalizeSettings(raw: Partial<Settings> | undefined): Settings {
  const st = { ...defaultSettings, ...(raw ?? {}) };
  if (!isLang(st.lang)) st.lang = defaultSettings.lang;
  if (typeof st.newPerDay !== 'number' || !(st.newPerDay >= 0)) st.newPerDay = defaultSettings.newPerDay;
  return st;
}

const MODES: TrainMode[] = ['line', 'today', 'mistakes', 'quick', 'memory', 'random'];

/** Card keys of version 1 were `${openingId}:${nodeId}`; version 2 uses the position, so transpositions share one card. */
function migrateCards(openings: Record<string, Opening>, cards: Record<string, unknown>): Record<string, Card> {
  const out: Record<string, Card> = {};
  for (const [k, v] of Object.entries(cards ?? {})) {
    if (!v || typeof v !== 'object') continue;
    if (k.includes('|')) {
      out[k] = migrateCard(v as Record<string, unknown>);
      continue;
    }
    const i = k.indexOf(':');
    const o = openings[k.slice(0, i)];
    const n = o?.nodes[k.slice(i + 1)];
    if (!n) continue;
    const id = `${turnOf(n.fen)}|${positionKey(n.fen)}`;
    const c = migrateCard(v as Record<string, unknown>);
    out[id] = out[id] ? mergeCards(out[id], c) : c;
  }
  return out;
}

/** Validates and upgrades stored data or a backup (version 1 or 2). Throws Error('errBadFormat' | 'errCorrupt'). */
export function normalize(data: unknown): AppState {
  const d = (data ?? {}) as Partial<AppState> & { version?: number; cards?: Record<string, unknown> };
  if (typeof d !== 'object' || !d.openings || typeof d.openings !== 'object') {
    throw new Error('errBadFormat');
  }
  for (const o of Object.values(d.openings)) {
    if (!o || !o.id || !o.rootId || !o.nodes || !o.nodes[o.rootId]) throw new Error('errCorrupt');
  }
  const history = (Array.isArray(d.history) ? d.history : [])
    .filter((h) => h && typeof h.date === 'number')
    .map((h) => ({
      ...h,
      mode: MODES.includes(h.mode) ? h.mode : 'line',
      source: h.source === 'lib' ? 'lib' : 'rep',
    })) as SessionRecord[];
  const profile = d.profile && typeof d.profile === 'object' ? d.profile : { onboarded: history.length > 0 || (d.version ?? 1) === 1 };
  return {
    version: 2,
    openings: d.openings,
    cards: migrateCards(d.openings, d.cards ?? {}),
    history,
    settings: normalizeSettings(d.settings),
    seeded: d.seeded ?? true,
    profile: { level: profile.level, onboarded: !!profile.onboarded },
    library: {
      favorites: Array.isArray(d.library?.favorites) ? d.library.favorites.filter((x) => typeof x === 'string') : [],
      recent: Array.isArray(d.library?.recent) ? d.library.recent.filter((x) => typeof x === 'string') : [],
    },
    lastTraining: d.lastTraining && typeof d.lastTraining.path === 'string' ? d.lastTraining : undefined,
  };
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Set when the state came from the first version's key and still has to be written in the new format. */
let migratedFromLegacy = false;

export function load(): AppState {
  const ls = storage();
  let raw: string | null | undefined;
  try {
    raw = ls?.getItem(STORAGE_KEY);
    if (raw) return normalize(JSON.parse(raw));
    raw = ls?.getItem(LEGACY_KEY);
    if (raw) {
      const st = normalize(JSON.parse(raw));
      migratedFromLegacy = true;
      return st;
    }
  } catch (e) {
    console.error('Failed to load data', e);
    // never lose unreadable data: keep a copy under a separate key before the app starts writing
    try {
      if (raw) ls?.setItem(`${STORAGE_KEY}:unreadable-${Date.now()}`, raw);
    } catch {
      /* storage full or unavailable */
    }
  }
  return emptyState();
}

let state: AppState = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saveError: string | null = null;

function write() {
  saveTimer = null;
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
    saveError = null;
  } catch (e) {
    saveError = String((e as Error)?.message ?? e);
    console.error('Failed to save data', e);
  }
}

function persist() {
  if (!storage()) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 150);
}

if (typeof window !== 'undefined') {
  const now = () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      write();
    }
  };
  window.addEventListener('beforeunload', now);
  window.addEventListener('pagehide', now);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && now());
  // data of the first version is written once in the new format; the old key stays as it was
  if (migratedFromLegacy) persist();
}

/** Writes pending changes immediately. */
export function flush() {
  if (saveTimer) clearTimeout(saveTimer);
  write();
}

export function lastSaveError() {
  return saveError;
}

export function getState() {
  return state;
}

export function setState(updater: (s: AppState) => AppState) {
  state = updater(state);
  persist();
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

/** Asks the browser not to evict the data under storage pressure (best effort). */
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* not supported */
  }
  return null;
}

// ---- actions ----

export function saveOpening(o: Opening) {
  setState((s) => ({ ...s, openings: { ...s.openings, [o.id]: { ...o, updatedAt: Date.now() } } }));
}

export function addOpenings(list: Opening[]) {
  setState((s) => ({ ...s, openings: { ...s.openings, ...Object.fromEntries(list.map((o) => [o.id, o])) } }));
}

/** Card ids of the trainable positions of an opening */
function cardIdsOf(o: Opening): Set<string> {
  const ids = new Set<string>();
  for (const n of Object.values(o.nodes)) {
    if (n.children.length && turnOf(n.fen) === o.side) ids.add(`${o.side}|${positionKey(n.fen)}`);
  }
  return ids;
}

/** Removes the opening; progress is removed only for positions that no other opening contains. */
export function deleteOpening(id: string) {
  setState((s) => {
    const removed = s.openings[id];
    if (!removed) return s;
    const openings = { ...s.openings };
    delete openings[id];
    const keep = new Set<string>();
    for (const o of Object.values(openings)) for (const k of cardIdsOf(o)) keep.add(k);
    const drop = cardIdsOf(removed);
    const cards: Record<string, Card> = {};
    for (const [k, v] of Object.entries(s.cards)) if (!drop.has(k) || keep.has(k)) cards[k] = v;
    return { ...s, openings, cards };
  });
}

export function gradePosition(side: Side, key: string, grade: Grade) {
  const id = `${side}|${key}`;
  setState((s) => ({ ...s, cards: { ...s.cards, [id]: review(s.cards[id], grade) } }));
}

export function addHistory(rec: SessionRecord) {
  setState((s) => ({ ...s, history: [rec, ...s.history].slice(0, 2000) }));
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function setProfile(patch: Partial<AppState['profile']>) {
  setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }));
}

export function toggleFavoriteGroup(id: string) {
  setState((s) => {
    const fav = s.library.favorites.includes(id) ? s.library.favorites.filter((x) => x !== id) : [id, ...s.library.favorites];
    return { ...s, library: { ...s.library, favorites: fav } };
  });
}

export function markRecentGroup(id: string) {
  if (getState().library.recent[0] === id) return;
  setState((s) => ({ ...s, library: { ...s.library, recent: [id, ...s.library.recent.filter((x) => x !== id)].slice(0, 20) } }));
}

export function setLastTraining(path: string, label: string) {
  setState((s) => ({ ...s, lastTraining: { path, label, at: Date.now() } }));
}

export function resetProgress(openingId?: string) {
  setState((s) => {
    if (!openingId) return { ...s, cards: {}, history: [] };
    const o = s.openings[openingId];
    const drop = o ? cardIdsOf(o) : new Set<string>();
    const cards: Record<string, Card> = {};
    for (const [k, v] of Object.entries(s.cards)) if (!drop.has(k)) cards[k] = v;
    return { ...s, cards, history: s.history.filter((h) => h.openingId !== openingId) };
  });
}

export function replaceState(next: AppState) {
  setState(() => next);
}

export function exportBackup(): string {
  return JSON.stringify({ app: 'debutatlas', exportedAt: new Date().toISOString(), ...state }, null, 1);
}

export function importBackup(json: string): AppState {
  const parsed = JSON.parse(json);
  const next = normalize(parsed);
  next.seeded = true;
  // the interface language is a device preference: keep the current one
  next.settings.lang = state.settings.lang;
  next.profile.onboarded = true;
  replaceState(next);
  flush();
  return next;
}
