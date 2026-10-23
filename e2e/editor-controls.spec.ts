import {test,expect} from '@playwright/test';
test('editor range, colored label, pills, cancel and persistence',async({page},testInfo)=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('編集対象');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();await openEntryEditor(entry);const dialog=page.getByRole('dialog',{name:'記録を編集'}),slider=dialog.getByRole('slider',{name:'編集する体調'});
 await expect(dialog.locator('.mood-track-visual')).toHaveCount(0);await expect(dialog.locator('.editor-range-visual')).toHaveCSS('height','22px');await expect(dialog.locator('.editor-range-thumb')).toHaveCSS('width','22px');await expect(dialog.locator('.editor-range-thumb')).toHaveCSS('height','22px');await expect(slider).toHaveCSS('opacity','0');
 await expect(slider).toHaveValue('3');await expect(slider).toHaveAttribute('step','1');await slider.focus();await slider.press('ArrowLeft');await expect(slider).toHaveValue('2');await expect(slider).toHaveAttribute('aria-valuetext','低め');await expect(dialog.locator('.editor-rating-value')).toContainText('低め');await expect.poll(()=>dialog.locator('.editor-range-visual').evaluate(track=>{const t=track.getBoundingClientRect(),thumb=track.querySelector('.editor-range-thumb')!.getBoundingClientRect();return (thumb.x+thumb.width/2-t.x-11)/(t.width-22);})).toBeCloseTo(.25,2);await page.screenshot({path:'test-results/editor-native-slider.png'});await testInfo.attach('editor-native-slider',{body:await dialog.screenshot(),contentType:'image/png'});const dotColor=await dialog.locator('.editor-rating-dot').evaluate(e=>getComputedStyle(e).backgroundColor);expect(dotColor).not.toBe('rgba(0, 0, 0, 0)');
 expect((await slider.boundingBox())!.height).toBeGreaterThanOrEqual(44);await dialog.locator('.editor-tags>summary').click();await dialog.getByRole('button',{name:'散歩',exact:true}).click();for(const tag of await dialog.locator('.tag-mark').all())await expect(tag).toHaveCSS('border-radius','999px');
 await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await openEntryEditor(entry);await expect(slider).toHaveValue('3');await slider.fill('2');await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(entry.locator('.sr-only')).toHaveText('低め');await page.reload();await openEntryEditor(page.locator('.journal-entry').last());await expect(slider).toHaveValue('2');await expect(dialog.locator('.editor-rating-dot')).toHaveCSS('background-color',dotColor);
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
