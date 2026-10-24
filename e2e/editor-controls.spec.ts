import {test,expect} from '@playwright/test';
test('editor meter beside tags, pills, cancel and persistence',async({page},testInfo)=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('編集対象');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();await openEntryEditor(entry);const dialog=page.getByRole('dialog',{name:'記録を編集'}),meter=dialog.getByRole('button',{name:/体調を選択：/});
 await expect(dialog.locator('input[type=range]')).toHaveCount(0);await expect(dialog.locator('.editor-range-visual,.mood-track-visual')).toHaveCount(0);
 await expect(meter).toHaveAttribute('aria-label','体調を選択：ふつう');await expect(meter).toHaveAttribute('aria-expanded','false');
 expect((await meter.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await meter.click();const menu=dialog.getByRole('group',{name:'体調の選択'});await expect(menu).toBeVisible();await expect(meter).toHaveAttribute('aria-expanded','true');await expect(menu.getByRole('button',{name:'ふつう',exact:true})).toHaveAttribute('aria-pressed','true');
 // The menu drops up from the meter (right-aligned with it) and every choice
 // is visible at once: no dialog scrolling is needed to reach 最高.
 const meterBox=(await meter.boundingBox())!,menuBox=(await menu.boundingBox())!,dialogBox=(await dialog.boundingBox())!,summaryBox=(await dialog.locator('.editor-tags>summary').boundingBox())!;
 // The meter shares the tags toggle's row, at its right end, instead of
 // taking a row of its own between the note and the tags.
 expect(Math.abs(meterBox.y-summaryBox.y)).toBeLessThanOrEqual(4);expect(Math.abs((meterBox.x+meterBox.width)-(dialogBox.x+dialogBox.width))).toBeLessThanOrEqual(26);
 expect(menuBox.y+menuBox.height).toBeLessThanOrEqual(meterBox.y+1);expect(Math.abs((menuBox.x+menuBox.width)-(meterBox.x+meterBox.width))).toBeLessThanOrEqual(24);
 expect(menuBox.x).toBeGreaterThanOrEqual(dialogBox.x);expect(menuBox.x+menuBox.width).toBeLessThanOrEqual(dialogBox.x+dialogBox.width);
 for(const item of await menu.getByRole('button').all())await expect(item).toBeInViewport();
 await menu.getByRole('button',{name:'低め',exact:true}).click();await expect(menu).toHaveCount(0);await expect(meter).toBeFocused();await expect(meter).toHaveAttribute('aria-label','体調を選択：低め');await expect.poll(()=>dialog.locator('.mood-gauge').getAttribute('data-value')).toBe('2');
 await page.screenshot({path:'test-results/editor-meter.png'});await testInfo.attach('editor-meter',{body:await dialog.screenshot(),contentType:'image/png'});const gaugeColor=await dialog.locator('.mood-gauge .gauge-fill').evaluate(e=>e.getAttribute('stroke'));expect(gaugeColor).toBeTruthy();
 await dialog.locator('.editor-tags>summary').click();await dialog.getByRole('button',{name:'散歩',exact:true}).click();for(const tag of await dialog.locator('.tag-mark').all())await expect(tag).toHaveCSS('border-radius','999px');
 await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await openEntryEditor(entry);await expect(meter).toHaveAttribute('aria-label','体調を選択：ふつう');
 await meter.click();await dialog.getByRole('group',{name:'体調の選択'}).getByRole('button',{name:'低め',exact:true}).click();await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(entry.locator('.sr-only')).toHaveText('低め');await page.reload();await openEntryEditor(page.locator('.journal-entry').last());await expect(meter).toHaveAttribute('aria-label','体調を選択：低め');await expect(dialog.locator('.mood-gauge .gauge-fill')).toHaveAttribute('stroke',gaugeColor!);
});
test('manager, search and recorded tag badges are pills',async({page})=>{
 await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('散歩');await page.getByRole('button',{name:'散歩を追加',exact:true}).click();await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.entry-tags .tag-label')).toHaveCSS('text-decoration-line','none');await expect(page.locator('.entry-tags .tag-mark')).toHaveCSS('border-radius','999px');
 for(const screen of ['タグ','検索']){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:screen,exact:true}).click();const badges=page.locator(screen==='タグ'?'.tag-manager .tag-mark':'.tag-browser .tag-mark');expect(await badges.count()).toBeGreaterThan(0);for(const tag of await badges.all())await expect(tag).toHaveCSS('border-radius','999px');}
 await expect(page.locator('.search-result-tags .tag-mark')).toHaveCSS('border-radius','999px');
});

async function openEntryEditor(entry:import('@playwright/test').Locator){
 await entry.locator('.bubble,.entry-rating-bar').click({position:{x:8,y:8}});
 await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','1');
 await entry.locator('.entry-edit').click();
}
