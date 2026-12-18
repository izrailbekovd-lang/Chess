import { test as base, expect, type Page } from '@playwright/test';
import { parsePgn } from '../src/lib/pgn';
import type { Lang } from '../src/i18n/langs';
import { STORAGE_KEY } from '../src/lib/store';

/**
 * One opening with a single line and no branches, so the opponent's replies are predictable.
 * White plays e4, Nf3, Bc4; the line ends on White's move so it finishes as "done".
 */
export const LINE_PGN = '1. e4 e5 2. Nf3 Nc6 3. Bc4 *';
export const WHITE_MOVES: [string, string][] = [
  ['e2', 'e4'],
  ['g1', 'f3'],
  ['f1', 'c4'],
];

export function makeState(opts: { lang?: Lang; theme?: 'light' | 'dark' } = {}) {
  const [game] = parsePgn(LINE_PGN, 'w');
  const o = game.opening;
  o.id = 'e2e-italian';
  o.name = 'E2E Italian';
  o.side = 'w';
  return {
    version: 2,
    openings: { [o.id]: o },
    cards: {},
    history: [],
    settings: {
      theme: opts.theme ?? 'light',
      boardTheme: 'brown',
      showCoords: true,
      showDests: true,
      animations: false,
      sound: false,
      lang: opts.lang ?? 'ru',
      newPerDay: 10,
    },
    seeded: true,
    profile: { level: 'amateur', onboarded: true },
    library: { favorites: [], recent: [] },
  };
}

/** Training screen for the prepared opening (own repertoire). */
export const TRAIN_URL = '#/train/line?src=rep&o=e2e-italian';

/** Puts a prepared state into localStorage before the app script runs (only on the first load). */
export async function seed(page: Page, state = makeState()) {
  await page.addInitScript(
    ([key, json]) => {
      if (!sessionStorage.getItem('e2e-seeded')) {
        localStorage.setItem(key, json);
        sessionStorage.setItem('e2e-seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify(state)] as const,
  );
}

export function square(page: Page, sq: string) {
  return page.locator(`[data-square="${sq}"]`);
}

/** Makes a move by clicking (or, on touch screens, tapping) the piece and then the destination square. */
export async function move(page: Page, from: string, to: string, { tap = false } = {}) {
  for (const sq of [from, to]) {
    if (tap) await square(page, sq).tap();
    else await square(page, sq).click();
  }
}

/** Waits until it is the trainee's turn again. */
export async function waitForUserTurn(page: Page) {
  await expect(page.getByTestId('hint')).toBeEnabled();
}

export const test = base;
export { expect };
