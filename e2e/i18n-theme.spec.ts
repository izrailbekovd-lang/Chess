import { expect, makeState, seed, test } from './fixtures';

test('switches to Uzbek and dark theme, and keeps both after reload', async ({ page }) => {
  await seed(page, makeState({ lang: 'ru', theme: 'light' }));
  await page.goto('#/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ru');
  await expect(html).toHaveAttribute('data-theme', 'light');

  await page.locator('.topbar .lang-switch').getByRole('button', { name: 'UZ' }).click();
  await expect(html).toHaveAttribute('lang', 'uz');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Debyut trenajyori');
  await expect(page.locator('.topnav')).toContainText('Kutubxona');
  await expect(page).toHaveTitle('Debyut trenajyori');

  await page.getByRole('button', { name: 'Mavzuni almashtirish' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(isDark(bg)).toBe(true);

  await page.reload();
  await expect(html).toHaveAttribute('lang', 'uz');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Debyut trenajyori');
});

test('training screen in Uzbek with dark theme', async ({ page }) => {
  await seed(page, makeState({ lang: 'uz', theme: 'dark' }));
  await page.goto('#/train/o/e2e-italian?side=w');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByTestId('feedback')).toContainText('Sizning yurishingiz');
  await page.getByTestId('hint').click();
  await expect(page.getByTestId('feedback')).toContainText('Maslahat: piyoda yuradi');
  await expect(page.getByTestId('reveal')).toHaveText('👁 Yurishni ko‘rsatish');
});

function isDark(rgb: string): boolean {
  const [r, g, b] = (rgb.match(/\d+/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 80;
}
