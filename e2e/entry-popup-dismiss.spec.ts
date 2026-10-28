import {test,expect} from '@playwright/test';
test('floating edit popup is exclusive and dismisses on outside tap, Escape, focus transfer, resize and scroll',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['前の合成記録','次の合成記録']){await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry').first().locator('.bubble')).toHaveText(note);}
 await page.keyboard.press('Escape');const entries=page.locator('.journal-entry'),first=entries.first(),last=entries.last(),edit=last.locator('.entry-edit');
 const reveal=async()=>{await last.locator('.bubble').click({position:{x:8,y:8}});await expect(edit).toHaveCSS('opacity','1');};
 await first.locator('.bubble').click();await reveal();await expect(page.locator('.entry-edit.is-revealed')).toHaveCount(1);await expect(first.locator('.entry-edit')).toHaveCSS('opacity','0');
 await page.keyboard.press('Escape');await expect(edit).toHaveCSS('opacity','0');await reveal();await page.mouse.click(5,200);await expect(edit).toHaveCSS('opacity','0');
 await edit.focus();await expect(edit).toHaveCSS('opacity','1');await input.focus();await expect(edit).toHaveCSS('opacity','0');await page.keyboard.press('Escape');
 await reveal();await page.setViewportSize({width:360,height:844});await expect(edit).toHaveCSS('opacity','0');
 for(let n=0;n<12;n++){const note=`スクロール用の合成記録${n}`;await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(entries.first().locator('.bubble')).toHaveText(note);}
 await page.keyboard.press('Escape');await entries.last().locator('.bubble').click({position:{x:8,y:8}});await expect(entries.last().locator('.entry-edit')).toHaveCSS('opacity','1');
 const y=await page.evaluate(()=>window.scrollY);expect(y).toBeGreaterThan(0);await page.evaluate(()=>window.scrollBy(0,-80));await expect(entries.last().locator('.entry-edit')).toHaveCSS('opacity','0');
});
