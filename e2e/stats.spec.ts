import type { Page } from '@playwright/test';
import { expect, move, seed, test, TRAIN_URL, WHITE_MOVES, waitForUserTurn } from './fixtures';

function stat(page: Page, label: string) {
  return page.locator('.stat-grid .stat').filter({ has: page.locator('.stat-label', { hasText: new RegExp(`^${label}$`) }) }).locator('.stat-value');
}

test('stats page is empty before training and updates after a line', async ({ page }) => {
  await seed(page);
  await page.goto('#/stats');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Моя статистика');

  await expect(stat(page, 'Тренировок')).toHaveText('0');
  await expect(stat(page, 'Точность')).toHaveText('—');
  await expect(stat(page, 'Позиций в репертуаре')).toHaveText('3');
  await expect(stat(page, 'Выучено вариантов')).toHaveText('0/1');
  await expect(page.getByText('Здесь появятся результаты ваших тренировок.').first()).toBeVisible();

  await page.goto(TRAIN_URL);
  for (const [from, to] of WHITE_MOVES) {
    await waitForUserTurn(page);
    await move(page, from, to);
  }
  await expect(page.getByTestId('next-line')).toBeVisible();

  await page.locator('.sidenav').getByRole('button', { name: 'Моя статистика' }).click();
  await expect(page).toHaveURL(/#\/stats$/);
  await expect(stat(page, 'Тренировок')).toHaveText('1');
  await expect(stat(page, 'Точность')).toHaveText('100%');
  await expect(stat(page, 'Дней подряд')).toHaveText('1');
  await expect(stat(page, 'Ошибки')).toHaveText('0');
  await expect(page.getByTestId('accuracy-chart')).toBeVisible();
  const rows = page.locator('table.table tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('E2E Italian');
  await expect(rows.first().locator('td.num').last()).toHaveText('100%');

  // progress survives a reload
  await page.reload();
  await expect(stat(page, 'Тренировок')).toHaveText('1');
  await expect(page.locator('table.table tbody tr')).toHaveCount(1);
});
