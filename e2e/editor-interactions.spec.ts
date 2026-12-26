import {test,expect} from '@playwright/test';
for(const theme of ['light','dark'] as const)test(`swipe and text selection do not reveal; neutral close and Escape discard unsaved changes (${theme})`,async({page})=>{
 await page.clock.install({time:new Date('2026-10-21T12:00:00Z')});
 await page.emulateMedia({colorScheme:theme});await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('選択できる合成本文');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last(),bubble=entry.locator('.bubble'),edit=entry.getByRole('button',{name:'この記録を編集'});
 const box=(await bubble.boundingBox())!;await page.mouse.move(box.x+10,box.y+10);await page.mouse.down();await page.mouse.move(box.x+35,box.y+10);await page.mouse.up();await expect(edit).toHaveCSS('opacity','0');
 await bubble.evaluate(el=>{const selection=window.getSelection()!;selection.removeAllRanges();const range=document.createRange();range.selectNodeContents(el);selection.addRange(range);});
 expect(await page.evaluate(()=>window.getSelection()?.toString())).toContain('選択できる');await expect(edit).toHaveCSS('opacity','0');await page.evaluate(()=>window.getSelection()?.removeAllRanges());
 await page.clock.pauseAt(new Date('2026-10-21T12:01:00Z'));await bubble.click();await expect(edit).toHaveCSS('opacity','1');await edit.click();await page.clock.resume();const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog.getByRole('button',{name:'キャンセル',exact:true})).toHaveCount(0);
 await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('破棄する本文');const close=dialog.getByRole('button',{name:'編集を閉じる'});await expect(close).toHaveCSS('border-top-style','solid');await expect(close).toHaveCSS('color',theme==='light'?'rgb(34, 40, 37)':'rgb(236, 241, 236)');await expect(dialog.getByRole('button',{name:'この記録を削除',exact:true})).not.toHaveCSS('color',await close.evaluate(el=>getComputedStyle(el).color));await close.click();await expect(bubble).toHaveText('選択できる合成本文');
 // Control only the one-second reveal window; discard checks use the running clock.
 await page.clock.pauseAt(new Date('2026-10-21T12:02:00Z'));await bubble.click();await expect(edit).toHaveCSS('opacity','1');await edit.click();await page.clock.resume();await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('Escで破棄');await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(bubble).toHaveText('選択できる合成本文');
});
test('delete confirmation cancellation preserves draft and confirmed synthetic deletion survives reload',async({page})=>{
 await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('削除専用の合成本文');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();await entry.locator('.bubble').click();await entry.getByRole('button',{name:'この記録を編集'}).click();const dialog=page.getByRole('dialog',{name:'記録を編集'});await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('キャンセル後も保持');
 page.once('dialog',async confirmation=>{expect(confirmation.type()).toBe('confirm');expect(confirmation.message()).toContain('元に戻せません');await confirmation.dismiss();});await dialog.getByRole('button',{name:'この記録を削除',exact:true}).click();await expect(dialog.getByRole('textbox',{name:'編集するひとこと'})).toHaveValue('キャンセル後も保持');await expect(entry).toHaveCount(1);
 page.once('dialog',confirmation=>confirmation.accept());await dialog.getByRole('button',{name:'この記録を削除',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(page.locator('.journal-entry')).toHaveCount(0);await page.reload();await expect(page.locator('.journal-entry')).toHaveCount(0);
});
