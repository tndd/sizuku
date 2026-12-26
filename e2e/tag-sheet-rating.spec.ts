import {test,expect} from '@playwright/test';

test('tag sheet dial opens a drop-up rating list that drives the posted rating',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();
 // The sheet rises from below (340ms); measure boxes only once it settles,
 // or separately fetched boxes straddle the motion and disagree.
 await expect.poll(()=>dialog.evaluate(el=>Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))).toBe(0);
 const dial=dialog.getByRole('button',{name:'体調を選択：ふつう',exact:true});
 await expect(dial).toBeVisible();
 const dialBox=(await dial.boundingBox())!;
 expect(dialBox.width).toBe(40);expect(dialBox.height).toBe(40);
 // A small text label sits immediately to the left of the dial.
 const label=dialog.locator('.sheet-rating-label');
 await expect(label).toHaveText('体調');
 const labelBox=(await label.boundingBox())!;
 expect(labelBox.x+labelBox.width).toBeLessThanOrEqual(dialBox.x);
 // The dial sits on the same row as the タグ一覧 summary, to its right.
 const summaryBox=(await dialog.locator('summary').boundingBox())!;
 expect(Math.abs((summaryBox.y+summaryBox.height/2)-(dialBox.y+dialBox.height/2))).toBeLessThan(10);
 expect(dialBox.x).toBeGreaterThan(summaryBox.x+summaryBox.width/2);
 await dial.click();
 const menu=page.getByRole('group',{name:'体調の選択',exact:true});
 await expect(menu).toBeVisible();
 // It is a drop-up list, not the slider popover.
 await expect(dialog.getByRole('slider')).toHaveCount(0);
 const menuBox=(await menu.boundingBox())!;
 expect(menuBox.y+menuBox.height).toBeLessThanOrEqual(dialBox.y+1);
 // In this first-run state (no frequent tags yet) the whole list, including
 // the top option, stays inside the viewport instead of being clipped by
 // the sheet's top edge.
 const worstBox=(await menu.getByRole('button',{name:'最悪',exact:true}).boundingBox())!;
 expect(worstBox.y).toBeGreaterThanOrEqual(0);
 await expect(menu.locator('.sheet-rating-dot').nth(0)).toHaveCSS('background-color','rgb(229, 83, 101)');
 await expect(menu.locator('.sheet-rating-dot').nth(2)).toHaveCSS('background-color','rgb(181, 190, 185)');
 await expect(menu.locator('.sheet-rating-dot').nth(4)).toHaveCSS('background-color','rgb(61, 146, 230)');
 // Escape closes only the list, not the sheet.
 await page.keyboard.press('Escape');
 await expect(menu).toHaveCount(0);await expect(dialog).toBeVisible();
 await dial.click();await expect(menu).toBeVisible();
 await menu.getByRole('button',{name:'最高',exact:true}).click();
 await expect(menu).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'体調を選択：最高',exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 // The composer meter shows the same rating, and posting uses it.
 await expect(page.getByRole('button',{name:'体調を選択：最高',exact:true})).toBeVisible();
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('シートで選んだ体調');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry .sr-only')).toHaveText('最高');
 // The composer's own slider popover is untouched.
 const trigger=page.getByRole('button',{name:/体調を選択：/});
 await trigger.click();
 await expect(page.getByRole('slider',{name:'体調',exact:true})).toBeVisible();
});
