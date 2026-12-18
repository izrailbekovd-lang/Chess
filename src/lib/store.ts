import { useSyncExternalStore } from 'react';
import type { Opening } from './tree';
import type { Card, Grade } from './srs';
import { review } from './srs';
import { detectLang, isLang, type Lang } from '../i18n/langs';

export type ThemeMode = 'dark' | 'light' | 'system';
export type BoardTheme = 'brown' | 'green' | 'blue' | 'gray';

export interface Settings {
  theme: ThemeMode;
  boardTheme: BoardTheme;
  showCoords: boolean;
  showDests: boolean;
  animations: boolean;
  sound: boolean;
  lang: Lang;
}

export type TrainMode = 'opening' | 'today' | 'mistakes';

export interface SessionRecord {
  id: string;
  date: number;
  openingId: string;
  openingName: string;
  mode: TrainMode;
  total: number;
  correct: number;
  hints: number;
  mistakes: number;
}

export interface AppState {
  version: 1;
  openings: Record<string, Opening>;
  cards: Record<string, Card>;
  history: SessionRecord[];
  settings: Settings;
  seeded: boolean;
}

export const STORAGE_KEY = 'chess-openings-trainer:v1';

export const defaultSettings: Settings = {
  theme: 'system',
  boardTheme: 'brown',
  showCoords: true,
  showDests: true,
  animations: true,
  sound: true,
  lang: detectLang(),
};

export function emptyState(): AppState {
  return { version: 1, openings: {}, cards: {}, history: [], settings: { ...defaultSettings }, seeded: false };
}

export function cardKey(openingId: string, nodeId: string) {
  return `${openingId}:${nodeId}`;
}

function load(): AppState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) {
    console.error('Не удалось загрузить данные', e);
  }
  return emptyState();
}

function normalizeSettings(raw: Partial<Settings> | undefined): Settings {
  const st = { ...defaultSettings, ...(raw ?? {}) };
  if (!isLang(st.lang)) st.lang = defaultSettings.lang;
  return st;
}

export function normalize(data: unknown): AppState {
  const d = (data ?? {}) as Partial<AppState>;
  if (typeof d !== 'object' || !d.openings || typeof d.openings !== 'object') {
    throw new Error('errBadFormat');
  }
  for (const o of Object.values(d.openings)) {
    if (!o || !o.id || !o.rootId || !o.nodes || !o.nodes[o.rootId]) throw new Error('errCorrupt');
  }
  return {
    version: 1,
    openings: d.openings,
    cards: d.cards ?? {},
    history: Array.isArray(d.history) ? d.history : [],
    settings: normalizeSettings(d.settings),
    seeded: d.seeded ?? true,
  };
}

let state: AppState = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persist() {
  if (typeof localStorage === 'undefined') return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Не удалось сохранить данные', e);
    }
  }, 150);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  });
  window.addEventListener('pagehide', () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  });
}

/** Writes pending changes to localStorage immediately. */
export function flush() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Не удалось сохранить данные', e);
  }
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

// ---- actions ----

export function saveOpening(o: Opening) {
  setState((s) => ({ ...s, openings: { ...s.openings, [o.id]: { ...o, updatedAt: Date.now() } } }));
}

export function deleteOpening(id: string) {
  setState((s) => {
    const openings = { ...s.openings };
    delete openings[id];
    const cards: Record<string, Card> = {};
    for (const [k, v] of Object.entries(s.cards)) if (!k.startsWith(id + ':')) cards[k] = v;
    return { ...s, openings, cards };
  });
}

export function gradePosition(openingId: string, nodeId: string, grade: Grade) {
  const key = cardKey(openingId, nodeId);
  setState((s) => ({ ...s, cards: { ...s.cards, [key]: review(s.cards[key], grade) } }));
}

export function addHistory(rec: SessionRecord) {
  setState((s) => ({ ...s, history: [rec, ...s.history].slice(0, 1000) }));
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function resetProgress(openingId?: string) {
  setState((s) => {
    if (!openingId) return { ...s, cards: {}, history: [] };
    const cards: Record<string, Card> = {};
    for (const [k, v] of Object.entries(s.cards)) if (!k.startsWith(openingId + ':')) cards[k] = v;
    return { ...s, cards, history: s.history.filter((h) => h.openingId !== openingId) };
  });
}

export function replaceState(next: AppState) {
  setState(() => next);
}

export function exportBackup(): string {
  return JSON.stringify({ app: 'chess-openings-trainer', exportedAt: new Date().toISOString(), ...state }, null, 1);
}

export function importBackup(json: string): AppState {
  const parsed = JSON.parse(json);
  const next = normalize(parsed);
  next.seeded = true;
  // the interface language is a device preference: keep the current one
  next.settings.lang = state.settings.lang;
  replaceState(next);
  return next;
}
