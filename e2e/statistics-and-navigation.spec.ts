import { test, expect, type Page } from '@playwright/test';
import { seedDemoData } from './demo-seed';

test.use({ timezoneId: 'Asia/Tokyo' });

async function navigate(page: Page, label: string) {
  await page.getByRole('button', { name: 'メニューを開く' }).click();
  await page.getByRole('navigation').getByRole('button', { name: label, exact: true }).click();
  await expect(page.locator('.sidebar-layer')).toHaveCount(0);
}

test('statistics supports overview, short-term medication response, and long-term comparison', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-18T12:00:00+09:00'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await seedDemoData(page);

  await navigate(page, '統計');
  await expect(page.getByRole('tab', { name: '推移・リズム' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.locator('.stat-trend-svg')).toBeVisible();
  await expect(page.locator('.stat-rhythm-block')).toHaveCount(2);

  // Period switching updates summary cleanly
  await page.getByRole('button', { name: '30日', exact: true }).click();
  await expect(page.getByRole('button', { name: '30日', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '全期間', exact: true }).click();
  await expect(page.locator('[data-overview-tag="服薬"]')).toBeVisible();

  // Short-term (PRN / event response) analyzes tags without blocking 服薬
  await page.getByRole('tab', { name: '短期の反応' }).click();
  const firstCard = page.locator('.stat-reaction-card').first();
  await expect(firstCard.locator('.stat-table')).toBeVisible();
  await expect(firstCard.locator('.stat-episodes li').first()).toBeVisible();
  await expect(page.locator('[data-short-tag="服薬"]')).toBeVisible();

  // Window switching works across 30分〜6時間後 / 当日そのあと / 翌日
  await page.getByRole('button', { name: '当日そのあと', exact: true }).click();
  await expect(page.getByRole('button', { name: '当日そのあと', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '翌日', exact: true }).click();
  await expect(page.getByRole('button', { name: '翌日', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const medNextDay = page.locator('[data-short-tag="服薬"]');
  await expect(medNextDay).toBeVisible();
  if ((await medNextDay.getAttribute('open')) === null) {
    await medNextDay.locator('summary').click();
  }
  await expect(medNextDay.locator('.stat-table')).toBeVisible();
  await expect(medNextDay.locator('.stat-episodes li').first()).toBeVisible();

  // Long-term (regular med / habit comparison) renders overlay chart and before/after controls
  await page.getByRole('tab', { name: '継続・比較' }).click();
  const tagSelect = page.getByLabel('比較するタグ');
  await expect(tagSelect).toBeVisible();
  await tagSelect.selectOption('服薬');
  await expect(page.locator('.stat-trend-svg')).toBeVisible();
  await page.getByRole('button', { name: '前後60日', exact: true }).click();
  await expect(page.getByRole('button', { name: '前後60日', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.stat-phase-grid')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('browser back and forward sync with screen navigation and reload preserves screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await navigate(page, '統計');
  await expect(page).toHaveURL(/\?screen=stats$/);
  await expect(page.getByRole('heading', { name: '統計', level: 1 })).toBeVisible();

  await navigate(page, 'カレンダー');
  await expect(page).toHaveURL(/\?screen=calendar$/);
  await expect(page.getByRole('heading', { name: 'カレンダー', level: 1 })).toBeVisible();

  await navigate(page, '設定');
  await expect(page).toHaveURL(/\?screen=settings$/);

  await page.goBack();
  await expect(page).toHaveURL(/\?screen=calendar$/);
  await expect(page.getByRole('heading', { name: 'カレンダー', level: 1 })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\?screen=stats$/);
  await expect(page.getByRole('heading', { name: '統計', level: 1 })).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(/\?screen=calendar$/);
  await expect(page.getByRole('heading', { name: 'カレンダー', level: 1 })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\?screen=calendar$/);
  await expect(page.getByRole('heading', { name: 'カレンダー', level: 1 })).toBeVisible();
});
