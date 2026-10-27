import {test,expect} from '@playwright/test';

// 選択中タグの枠は、見えているチップ（.tag-mark）自体に密着して描く。
// ボタン箱は当たり判定ぶんチップより大きい（編集側は min-height:44px）
// ので、ボタンに枠を描くと枠だけが浮いて見える（2026-10-27 本人指摘）。
for(const mode of ['pill','dot'] as const){
 test(`selected tag frame hugs the chip itself (${mode})`,async({page})=>{
  if(mode==='dot') await page.addInitScript(()=>localStorage.setItem('sizuku-tag-style','dot'));
  await page.goto('/');
  await page.getByRole('button',{name:'タグを選択',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
  const chipButton=dialog.getByRole('button',{name:'散歩',exact:true}).first();
  await chipButton.click();
  await expect(chipButton).toHaveAttribute('aria-pressed','true');
  // ボタン側に枠は残っていない
  await expect(chipButton).toHaveCSS('box-shadow','none');
  // 枠はチップ自身の box-shadow で、ズレなしのリング
  const mark=chipButton.locator('.tag-mark');
  const shadow=await mark.evaluate(el=>getComputedStyle(el).boxShadow);
  expect(shadow).toContain('0px 0px 0px 2px');
  // チップの境界もリングと同じ色にして、地とリングの間に暗い継ぎ目を残さない
  const frame=await mark.evaluate(el=>{const s=getComputedStyle(el);return {border:s.borderTopColor,shadow:s.boxShadow};});
  expect(frame.shadow.startsWith(frame.border)).toBe(true);
  // 選択を外すと枠も消える
  await chipButton.click();
  await expect(chipButton).toHaveAttribute('aria-pressed','false');
  await expect(mark).toHaveCSS('box-shadow','none');
 });
}

test('search filter pill keeps a single contour in dot mode',async({page})=>{
 // ダーク側で固定する: ドット型の目印は地に合わせた濃い文字色を持つため、
 // 地を外した検索フィルターでは文字色も戻さないと暗い地で読めなくなる
 await page.addInitScript(()=>{localStorage.setItem('sizuku-tag-style','dot');localStorage.setItem('sizuku-theme','dark');});
 await page.goto('/');
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'検索',exact:true}).click();
 const browser=page.locator('.search-screen .tag-browser');
 await browser.locator('summary').click();
 await browser.getByRole('button',{name:'散歩',exact:true}).first().click();
 // 選択中フィルターのピルが輪郭を持ち、中の目印は二重の輪郭を持たない
 const filterMark=page.locator('.search-filter .tag-mark').first();
 await expect(filterMark).toBeVisible();
 await expect(filterMark).toHaveCSS('border-top-width','0px');
 await expect(filterMark).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(filterMark).toHaveCSS('color','rgb(237, 242, 236)');
});
