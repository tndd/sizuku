import {test,expect} from '@playwright/test';
import {sitesFixture} from '../tests/helpers/sites-fixture.mjs';

// The imported-originals viewer was removed from the settings screen
// (Issue #147); the import capability and the lossless retention of the
// original inside the archive are still verified here through the export.
test('old Sites import works offline, reloads, and keeps the original losslessly',async({page,context})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'メニューを開く'}).click();
  await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();
  await expect(page.getByRole('button',{name:'sizukuバックアップを追加読み込み ↑'})).toBeEnabled();
  await context.setOffline(true);
  const source=sitesFixture();
  await page.locator('input[type=file]').setInputFiles({name:'old-shizuku.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});
  await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
  const downloaded=page.waitForEvent('download');
  await page.getByRole('button',{name:'自分の記録を書き出す ↓'}).click();
  const {readFile}=await import('node:fs/promises');
  const exported=JSON.parse(await readFile((await(await downloaded).path())!,'utf8'));
  expect(exported.sitesArchives).toEqual([source]);
  await context.setOffline(false);await page.reload();
  await expect(page.locator('.bubble').filter({hasText:'移植確認用の架空記録'})).toHaveCount(1);
  await expect(page.locator('.bubble').filter({hasText:'架空の削除済み記録'})).toHaveCount(0);
  await page.getByRole('button',{name:'メニューを開く'}).click();
  await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();
  await expect(page.getByText(/1件の記録 · 総括1件 · ごみ箱1件/)).toHaveCount(0);
  await page.screenshot({path:'test-results/sites-import-settings.png',fullPage:true});
});
