import { expect, move, seed, square, test, WHITE_MOVES, waitForUserTurn } from './fixtures';

test.beforeEach(async ({ page }) => {
  await seed(page);
});

test('trains a line from start to finish', async ({ page }) => {
  await page.goto('#/train/o/e2e-italian?side=w');
  const feedback = page.getByTestId('feedback');
  await expect(feedback).toContainText('Ваш ход');

  for (const [i, [from, to]] of WHITE_MOVES.entries()) {
    await waitForUserTurn(page);
    await move(page, from, to);
    if (i < WHITE_MOVES.length - 1) await expect(feedback).toContainText('Соперник');
  }

  await expect(feedback).toContainText('Безупречно');
  await expect(page.getByTestId('next-line')).toBeVisible();
  const result = page.locator('.result-stats');
  await expect(result).toContainText('100%');
  await expect(result).toContainText('3/3');
});

test('rejects a wrong move', async ({ page }) => {
  await page.goto('#/train/o/e2e-italian?side=w');
  await waitForUserTurn(page);
  await move(page, 'd2', 'd4');
  await expect(page.getByTestId('feedback')).toContainText('не тот ход');
  // the pawn stays on d2
  await expect(square(page, 'd2').locator('[data-piece]')).toHaveCount(1);
});

test('hint highlights the piece to move and counts in the result', async ({ page }) => {
  await page.goto('#/train/o/e2e-italian?side=w');
  await waitForUserTurn(page);

  await page.getByTestId('hint').click();
  const feedback = page.getByTestId('feedback');
  await expect(feedback).toContainText('Подсказка: ходит пешка');
  // react-chessboard puts squareStyles on the square's inner div
  await expect(square(page, 'e2').locator('> div[style*="box-shadow"]')).toHaveCount(1);
  await expect(page.locator('[data-square] > div[style*="box-shadow"]')).toHaveCount(1);

  await move(page, 'e2', 'e4');
  await expect(feedback).toContainText('Правильно. e4');
  for (const [from, to] of WHITE_MOVES.slice(1)) {
    await waitForUserTurn(page);
    await move(page, from, to);
  }
  await expect(feedback).toContainText('Вариант завершён');
  const result = page.locator('.result-stats');
  await expect(result).toContainText('2/3');
  await expect(result.locator('.stat').filter({ hasText: 'Подсказки' })).toContainText('1');
});

test('reveal names the right move', async ({ page }) => {
  await page.goto('#/train/o/e2e-italian?side=w');
  await waitForUserTurn(page);
  await page.getByTestId('reveal').click();
  await expect(page.getByTestId('feedback')).toContainText('Правильный ход: e4');
});
