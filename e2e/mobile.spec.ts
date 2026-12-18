import { expect, move, seed, test, WHITE_MOVES, waitForUserTurn } from './fixtures';

test.beforeEach(async ({ page }) => {
  await seed(page);
});

test('iPhone SE: bottom navigation instead of the top one, no horizontal scroll', async ({ page }) => {
  await page.goto('#/');
  await expect(page.locator('.bottomnav')).toBeVisible();
  await expect(page.locator('.topnav')).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.locator('.bottomnav').getByRole('button', { name: /Библиотека/ }).click();
  await expect(page).toHaveURL(/#\/library/);
});

test('iPhone SE: board fits the screen and a line can be trained by taps', async ({ page }) => {
  await page.goto('#/train/o/e2e-italian?side=w');
  const board = page.getByTestId('board');
  await expect(board).toBeVisible();
  const box = (await board.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  expect(box.width).toBeGreaterThan(vp.width * 0.8);

  for (const [from, to] of WHITE_MOVES) {
    await waitForUserTurn(page);
    await move(page, from, to, { tap: true });
  }
  await expect(page.getByTestId('feedback')).toContainText('Безупречно');
  await expect(page.getByTestId('next-line')).toBeInViewport();
});
