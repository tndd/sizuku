import { test, expect } from '@playwright/test';

test('selected tag frame hugs the chip itself (pill)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'タグを選択', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'タグを選択', exact: true });
  const chipButton = dialog.getByRole('button', { name: '散歩', exact: true }).first();
  await chipButton.click();
  await expect(chipButton).toHaveAttribute('aria-pressed', 'true');
  await expect(chipButton).toHaveCSS('box-shadow', 'none');
  const mark = chipButton.locator('.tag-mark');
  const shadow = await mark.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).toContain('0px 0px 0px 2px');
  const frame = await mark.evaluate((el) => {
    const s = getComputedStyle(el);
    return { border: s.borderTopColor, shadow: s.boxShadow };
  });
  expect(frame.shadow.startsWith(frame.border)).toBe(true);
  await chipButton.click();
  await expect(chipButton).toHaveAttribute('aria-pressed', 'false');
  await expect(mark).toHaveCSS('box-shadow', 'none');
});

test('search filter pill keeps a single contour in dark mode', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('sizuku-theme', 'dark');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'メニューを開く' }).click();
  await page.getByRole('navigation').getByRole('button', { name: '検索', exact: true }).click();
  const browser = page.locator('.search-screen .tag-browser');
  await browser.getByRole('button', { name: '散歩', exact: true }).first().click();
  const filterMark = page.locator('.search-filter .tag-mark').first();
  await expect(filterMark).toBeVisible();
  await expect(filterMark).toHaveCSS('border-top-width', '0px');
  await expect(filterMark).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(filterMark).toHaveCSS('color', 'rgb(236, 241, 236)');
});
