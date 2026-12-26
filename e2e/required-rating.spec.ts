import {test,expect} from '@playwright/test';
test.use({hasTouch:true});
test('体調を操作しなくても通常投稿と体調だけの投稿はふつう3になる',async({page})=>{
 await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),send=page.getByRole('button',{name:'記録を送信',exact:true});
 await expect(send).toBeEnabled();
 await input.fill('そのまま記録');
 await send.tap();
 const entry=page.locator('.journal-entry').first();
 await expect(entry.locator('.sr-only')).toHaveText('ふつう');
 const neutralDotColor=await entry.locator('.timeline-dot').evaluate(el=>getComputedStyle(el).backgroundColor);
 await expect(entry.locator('.bubble')).toBeVisible();
 await page.reload();
 await expect(entry.locator('.sr-only')).toHaveText('ふつう');
 await openEntryEditor(entry);
 const dialog=page.getByRole('dialog',{name:'記録を編集'}),meter=dialog.getByRole('button',{name:/体調を選択：/});
 await expect(dialog.locator('input[type=range]')).toHaveCount(0);
 await expect(meter).toHaveAttribute('aria-label','体調を選択：ふつう');await expect.poll(()=>dialog.locator('.mood-gauge').getAttribute('data-value')).toBe('3');
 await meter.tap();const menu=dialog.getByRole('group',{name:'体調の選択'});await expect(menu.getByRole('button',{name:'ふつう',exact:true})).toHaveAttribute('aria-pressed','true');
 await menu.getByRole('button',{name:'最悪',exact:true}).tap();await expect(meter).toHaveAttribute('aria-label','体調を選択：最悪');await expect.poll(()=>dialog.locator('.mood-gauge').getAttribute('data-value')).toBe('1');
 await page.getByRole('button',{name:'変更を保存',exact:true}).tap();
 await expect(page.getByRole('dialog',{name:'記録を編集'})).toHaveCount(0);
 await expect(entry.locator('.sr-only')).toHaveText('最悪');
 await page.reload();
 await expect(entry.locator('.sr-only')).toHaveText('最悪');
 await expect(send).toBeEnabled();
 await send.tap();
 await expect(page.locator('.journal-entry')).toHaveCount(2);
 await expect(page.locator('.entry-rating-bar')).toHaveAttribute('aria-label','体調：ふつう');
 await expect(page.locator('.entry-rating-bar')).toHaveCSS('background-color',neutralDotColor);
 await page.reload();
 await expect(page.locator('.journal-entry')).toHaveCount(2);
 await page.screenshot({path:'test-results/rating-default-neutral.png'});
});
test('古い未選択フラグも一貫してふつう3と描画・検索・集計する',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-10-21T12:00:00+09:00'));
 await page.goto('/');
 async function nav(label:string){
  await page.getByRole('button',{name:'メニューを開く'}).click();
  await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
 }
 await nav('設定');
 const records=[
  {id:'00000000-0000-4000-8000-000000000081',at:'2026-10-19T10:00:00+09:00',rating:3,ratingExplicit:false,note:'古い本文',tags:[]},
  {id:'00000000-0000-4000-8000-000000000082',at:'2026-10-19T11:00:00+09:00',rating:5,ratingExplicit:false,note:'',tags:[]}
 ];
 await page.locator('input[type=file]').setInputFiles({name:'legacy-neutral.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await nav('記録');
 await expect(page.locator('.timeline-dot')).toHaveCount(2);
 const dotColors=await page.locator('.timeline-dot').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundColor));
 expect(new Set(dotColors).size).toBe(1);
 await expect(page.locator('.journal-timeline-overlay [data-connection=solid] .timeline-connection')).toHaveCount(1);
 await expect(page.locator('.entry-rating-bar')).toHaveAttribute('aria-label','体調：ふつう');
 await nav('検索');
 await expect(page.locator('.search-result-meta').first()).toContainText('ふつう');
 await expect(page.getByText('未選択',{exact:true})).toHaveCount(0);
 await nav('カレンダー');
 const day=page.getByRole('button',{name:'2026-10-19 · 評価3のみ · 2件'});
 await expect(day.locator('.range-circle')).toBeVisible();
 await page.screenshot({path:'test-results/rating-legacy-neutral.png'});
});
test('keyboard follows delayed Android viewport changes, reopens, and does not mistake zoom for a keyboard',async({page})=>{
 await page.goto('/');await expect(page.locator('meta[name=viewport]')).toHaveAttribute('content',/interactive-widget=resizes-content/);const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.tap();await input.fill('Androidの下書き');
 // Some Android versions report viewport geometry after the resize event, not in the same frame.
 await page.evaluate(()=>{visualViewport!.dispatchEvent(new Event('resize'));setTimeout(()=>{Object.defineProperties(visualViewport!,{height:{configurable:true,value:innerHeight-270},scale:{configurable:true,value:1.00001}});},80);});await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, -270)');
 // The header floats and lets taps pass through, so an outside tap is a coordinate tap on the page background.
 await page.touchscreen.tap(370,22);await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, 0)');await input.tap();await expect(input).toBeFocused();await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, -270)');
 await page.evaluate(()=>{Object.defineProperty(visualViewport!,'scale',{configurable:true,value:1.5});visualViewport!.dispatchEvent(new Event('resize'));});await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, 0)');await expect(input).toHaveValue('Androidの下書き');
});


async function openEntryEditor(entry:import('@playwright/test').Locator){
 await entry.locator('.bubble,.entry-rating-bar').tap();
 await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','1');
 await entry.locator('.entry-edit').tap();
}
