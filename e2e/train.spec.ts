import { expect, move, seed, square, test, TRAIN_URL, WHITE_MOVES, waitForUserTurn } from './fixtures';

test.beforeEach(async ({ page }) => {
  await seed(page);
});

test('trains a line from start to finish', async ({ page }) => {
  await page.goto(TRAIN_URL);
  const feedback = page.getByTestId('feedback');
  await expect(feedback).toContainText('Ваш ход');

  for (const [i, [from, to]] of WHITE_MOVES.entries()) {
    await waitForUserTurn(page);
    await move(page, from, to);
    if (i < WHITE_MOVES.length - 1) await expect(feedback).toContainText('Соперник');
  }

  await expect(feedback).toContainText('Безупречно');
  await expect(page.getByTestId('next-line')).toBeVisible();

  await page.getByTestId('finish').click();
  const summary = page.getByTestId('summary');
  await expect(summary).toBeVisible();
  await expect(stat(summary, 'Сделано ходов')).toHaveText('3');
  await expect(stat(summary, 'Ошибки')).toHaveText('0');
  await expect(stat(summary, 'Точность')).toHaveText('100%');
});

test('old links #/train/o/<id> still open the training', async ({ page }) => {
  await page.goto('#/train/o/e2e-italian?side=w');
  await expect(page.getByTestId('feedback')).toContainText('Ваш ход');
  await expect(page.getByTestId('board')).toBeVisible();
});

test('rejects a move that is not in the line', async ({ page }) => {
  await page.goto(TRAIN_URL);
  await waitForUserTurn(page);
  await move(page, 'd2', 'd4');
  await expect(page.getByTestId('feedback')).toContainText('его нет в вашем варианте');
  // the pawn stays on d2
  await expect(square(page, 'd2').locator('[data-piece]')).toHaveCount(1);
});

test('hint highlights the piece, then the target square, and counts in the summary', async ({ page }) => {
  await page.goto(TRAIN_URL);
  await waitForUserTurn(page);
  const feedback = page.getByTestId('feedback');
  // react-chessboard puts squareStyles on the square's inner div
  const highlighted = page.locator('[data-square] > div[style*="box-shadow"]');

  await page.getByTestId('hint').click();
  await expect(feedback).toContainText('Подсказка 1: ходит пешка');
  await expect(highlighted).toHaveCount(1);
  await expect(square(page, 'e2').locator('> div[style*="box-shadow"]')).toHaveCount(1);

  await expect(page.getByTestId('hint')).toHaveText('💡 Ещё подсказка');
  await page.getByTestId('hint').click();
  await expect(feedback).toContainText('Подсказка 2: целевое поле e4');
  await expect(highlighted).toHaveCount(2);
  await expect(page.getByTestId('hint')).toBeDisabled();

  await move(page, 'e2', 'e4');
  await expect(feedback).toContainText('Правильно. e4');
  for (const [from, to] of WHITE_MOVES.slice(1)) {
    await waitForUserTurn(page);
    await move(page, from, to);
  }
  await expect(feedback).toContainText('Вариант завершён');

  await page.getByTestId('finish').click();
  const summary = page.getByTestId('summary');
  await expect(stat(summary, 'Подсказки')).toHaveText('1');
  await expect(stat(summary, 'Точность')).toHaveText('67%');
  // the hinted position is offered for repetition
  await expect(summary.locator('.repeat-list li')).toHaveCount(1);
});

test('reveal names the right move', async ({ page }) => {
  await page.goto(TRAIN_URL);
  await waitForUserTurn(page);
  await page.getByTestId('reveal').click();
  await expect(page.getByTestId('feedback')).toContainText('Правильный ход: e4');
});

function stat(scope: import('@playwright/test').Locator, label: string) {
  return scope.locator('.stat').filter({ hasText: label }).locator('.stat-value');
}
