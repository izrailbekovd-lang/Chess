import { expect, move, seed, test, TRAIN_URL, WHITE_MOVES, waitForUserTurn } from './fixtures';

test.beforeEach(async ({ page }) => {
  await seed(page);
});

test('iPhone SE: bottom navigation instead of the sidebar, no horizontal scroll', async ({ page }) => {
  await page.goto('#/');
  await expect(page.locator('.bottomnav')).toBeVisible();
  await expect(page.locator('.sidebar')).toBeHidden();
  await expect(page.locator('.topbar')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await page.locator('.bottomnav').getByRole('button', { name: /Статистика/ }).tap();
  await expect(page).toHaveURL(/#\/stats/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Моя статистика');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('iPhone SE: board fits the screen and a line can be trained by taps', async ({ page }) => {
  await page.goto(TRAIN_URL);
  const board = page.getByTestId('board');
  await expect(board).toBeVisible();
  const box = (await board.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  expect(box.width).toBeGreaterThan(vp.width * 0.8);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  for (const [from, to] of WHITE_MOVES) {
    await waitForUserTurn(page);
    await move(page, from, to, { tap: true });
  }
  await expect(page.getByTestId('feedback')).toContainText('Безупречно');
  const next = page.getByTestId('next-line');
  await next.scrollIntoViewIfNeeded();
  await expect(next).toBeInViewport();
});

function horizontalOverflow(page: import('@playwright/test').Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
