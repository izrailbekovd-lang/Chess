import { expect, makeState, seed, test, TRAIN_URL } from './fixtures';

test('switches to Uzbek and dark theme, and keeps both after reload', async ({ page }) => {
  await seed(page, makeState({ lang: 'ru', theme: 'light' }));
  await page.goto('#/stats');
  const html = page.locator('html');
  const sidebar = page.locator('.sidebar');
  await expect(html).toHaveAttribute('lang', 'ru');
  await expect(html).toHaveAttribute('data-theme', 'light');

  await sidebar.locator('.lang-switch').getByRole('button', { name: 'UZ' }).click();
  await expect(html).toHaveAttribute('lang', 'uz');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mening statistikam');
  await expect(sidebar.locator('.sidenav')).toContainText('Debyutlar kutubxonasi');
  await expect(page).toHaveTitle('DebutAtlas — Shaxmat debyutlari atlasi');

  await sidebar.getByRole('button', { name: 'Mavzuni almashtirish' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(isDark(bg), `body background ${bg}`).toBe(true);

  await page.reload();
  await expect(html).toHaveAttribute('lang', 'uz');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mening statistikam');
});

test('training screen in Uzbek with dark theme', async ({ page }) => {
  await seed(page, makeState({ lang: 'uz', theme: 'dark' }));
  await page.goto(TRAIN_URL);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const feedback = page.getByTestId('feedback');
  await expect(feedback).toContainText('Sizning yurishingiz');
  await page.getByTestId('hint').click();
  await expect(feedback).toContainText('1-maslahat: piyoda yuradi');
  await expect(page.getByTestId('reveal')).toHaveText('👁 To‘g‘ri yurishni ko‘rsatish');
  await expect(page.getByTestId('finish')).toHaveText('✕ Mashqni yakunlash');
});

function isDark(rgb: string): boolean {
  const [r, g, b] = (rgb.match(/\d+/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 80;
}
