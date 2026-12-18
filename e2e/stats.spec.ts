import { expect, move, seed, test, WHITE_MOVES, waitForUserTurn } from './fixtures';

function stat(page: import('@playwright/test').Page, label: string) {
  return page.locator('.stats-row .stat').filter({ hasText: label }).locator('.stat-value');
}

test('home stats are empty before training and update after a line', async ({ page }) => {
  await seed(page);
  await page.goto('#/');

  await expect(stat(page, 'Точность')).toHaveText('—');
  await expect(stat(page, 'Выучено вариантов')).toHaveText('0/1');
  await expect(stat(page, 'Выучено позиций')).toHaveText('0/3');
  await expect(page.getByText('Здесь появятся результаты')).toBeVisible();

  await page.getByTestId('start-opening').click();
  for (const [from, to] of WHITE_MOVES) {
    await waitForUserTurn(page);
    await move(page, from, to);
  }
  await expect(page.getByTestId('next-line')).toBeVisible();

  await page.locator('.topnav').getByRole('button', { name: 'Главная' }).click();
  await expect(stat(page, 'Точность')).toHaveText('100%');
  const history = page.locator('.history-row');
  await expect(history).toHaveCount(1);
  await expect(history).toContainText('E2E Italian');
  await expect(history).toContainText('100% · 3/3');
  await expect(stat(page, 'Дней подряд')).toHaveText('1');

  // progress survives a reload
  await page.reload();
  await expect(stat(page, 'Точность')).toHaveText('100%');
  await expect(page.locator('.history-row')).toHaveCount(1);
});
