import {test,expect} from '@playwright/test';
for(const width of [320,390,600,1280])test(`floating edit target preserves content width and stays within viewport (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['短','短文','🙂','改行を含む長い記録\n'+('LongUnbrokenText'.repeat(12))]){
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await page.keyboard.press('Escape');
  const entry=page.locator('.journal-entry').first(),bubble=entry.locator('.bubble'),edit=entry.locator('.entry-edit');await expect(bubble).toHaveText(note);await bubble.scrollIntoViewIfNeeded();
  await expect(page.locator('.composer')).toHaveCSS('height','44px');await expect.poll(()=>page.locator('.chat').evaluate(chat=>Math.abs(parseFloat(getComputedStyle(chat).paddingBottom)-(innerHeight-document.querySelector('.composer-wrap')!.getBoundingClientRect().top+12)))).toBeLessThan(.5);const before=await bubble.boundingBox();await bubble.click({position:{x:8,y:8}});await expect(edit).toHaveCSS('opacity','1');expect(await bubble.boundingBox()).toEqual(before);
  const rect=await edit.boundingBox();expect(rect!.width).toBe(44);expect(rect!.height).toBe(44);expect(rect!.x).toBeGreaterThanOrEqual(8);expect(rect!.x+44).toBeLessThanOrEqual(width-8);expect(rect!.y).toBeGreaterThanOrEqual(52);expect(rect!.y+44).toBeLessThanOrEqual(836);
  await edit.click();const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await expect(dialog).toHaveCount(0);
 }
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();const empty=page.locator('.journal-entry').first();await expect(empty.locator('.entry-rating-bar')).toBeVisible();const columnWidth=await page.locator('.day-heading').first().evaluate(el=>el.getBoundingClientRect().width);expect(await empty.locator('.entry-rating-bar').evaluate(e=>e.getBoundingClientRect().width)).toBeCloseTo(columnWidth*0.33,0);await openEntryEditor(empty);await expect(page.getByRole('dialog',{name:'記録を編集'})).toBeVisible();
});

async function openEntryEditor(entry:import('@playwright/test').Locator){
 await entry.locator('.bubble,.entry-rating-bar').click({position:{x:8,y:4}});
 await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','1');
 await entry.locator('.entry-edit').click();
}

test('edit reveal expires after one second, repeated taps reset it, and focus keeps it available',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.clock.install({time:new Date('2026-10-21T12:00:00Z')});await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('再タップとフォーカスの確認');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last(),bubble=entry.locator('.bubble'),edit=entry.getByRole('button',{name:'この記録を編集'});
 // Sending leaves the composer expanded. Settle that independent 96→44px
 // transition before measuring edit-marker layout stability.
 await page.keyboard.press('Escape');await expect(page.locator('.composer-wrap')).not.toHaveClass(/is-editing/);await expect(page.locator('.composer')).toHaveCSS('height','44px');
 await expect.poll(()=>page.locator('.chat').evaluate(chat=>Math.abs(parseFloat(getComputedStyle(chat).paddingBottom)-(innerHeight-document.querySelector('.composer-wrap')!.getBoundingClientRect().top+12)))).toBeLessThan(.5);
 await expect(edit).toHaveCSS('opacity','0');await page.clock.pauseAt(new Date('2026-10-21T12:01:00Z'));const hidden=await bubble.boundingBox();
 await bubble.click();await expect(edit).toHaveCSS('opacity','1');expect(await bubble.boundingBox()).toEqual(hidden);
 await page.clock.runFor(800);await expect(edit).toHaveCSS('opacity','1');await bubble.click();await page.clock.runFor(800);await expect(edit).toHaveCSS('opacity','1');
 await page.clock.runFor(250);await expect(edit).toHaveCSS('opacity','0');expect(await bubble.boundingBox()).toEqual(hidden);
 await edit.focus();await page.clock.runFor(2000);await expect(edit).toBeFocused();await expect(edit).toHaveCSS('opacity','1');await edit.press('Enter');await expect(page.getByRole('dialog',{name:'記録を編集'})).toBeVisible();
});
