import {test,expect} from '@playwright/test';

// Design unification, record unit: the record screen wears the same
// floating screen-name pill as the other screens, the editor's tag
// browser matches the picker sheet's form, and the in-picker tag
// creation form shares the tag manager's form grammar.
test('record screen header shows the floating screen-name pill like other screens',async({page})=>{
 await page.goto('/');
 const pill=page.getByRole('heading',{name:'記録',exact:true});
 await expect(pill).toBeVisible();
 await expect(pill).toHaveCSS('border-radius','999px');
 await expect(pill).toHaveCSS('background-color','rgb(255, 255, 255)');
 // The pill sits beside the menu button, and the view menu still opens.
 const boxes=await page.evaluate(()=>{
  const menu=document.querySelector('header .icon')!.getBoundingClientRect();
  const h1=document.querySelector('header h1')!.getBoundingClientRect();
  const view=document.querySelector('header .view-menu-wrap')!.getBoundingClientRect();
  return {menuRight:menu.right,pillLeft:h1.left,pillTop:h1.top,menuTop:menu.top,viewLeft:view.left,pillRight:h1.right};
 });
 expect(boxes.pillLeft).toBeGreaterThanOrEqual(boxes.menuRight);
 expect(Math.abs(boxes.pillTop-boxes.menuTop)).toBeLessThan(10);
 expect(boxes.viewLeft).toBeGreaterThan(boxes.pillRight);
 await page.getByRole('button',{name:'表示設定',exact:true}).click();
 await expect(page.getByRole('menuitemradio',{name:'ドット型'})).toBeVisible();
});

test('editor tag browser matches the picker sheet form',async({page})=>{
 await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('型揃えの対象');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();
 await entry.locator('.bubble').click();
 await entry.getByRole('button',{name:'この記録を編集'}).click();
 const editor=page.getByRole('dialog',{name:'記録を編集'});
 await expect(editor).toBeVisible();
 await editor.locator('summary').filter({hasText:'タグ・数量を編集'}).click();
 // The all-tags summary is the sheet's pill bar, not plain text.
 const summary=editor.locator('.all-tag-groups>summary');
 await expect(summary).toHaveCSS('border-radius','999px');
 await expect(summary).toHaveCSS('border-top-width','1px');
 await expect(summary).toHaveCSS('background-color','rgb(237, 241, 236)');
 expect((await summary.boundingBox())!.height).toBe(44);
 // Chips are framed pills with the same border as the sheet's.
 const chip=editor.getByRole('button',{name:'散歩',exact:true}).first().locator('.tag-mark');
 await expect(chip).toHaveCSS('border-radius','999px');
 await expect(chip).toHaveCSS('border-top-width','1px');
 await expect(chip).toHaveCSS('background-color','rgb(255, 255, 255)');
});

test('picker add form shares the tag manager form grammar and the quantity note is trimmed',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await dialog.getByRole('button',{name:'新たなタグ追加',exact:true}).click();
 const form=dialog.getByRole('form',{name:'新たなタグ追加',exact:true});
 await expect(form).toBeVisible();
 await expect(form).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(form).toHaveCSS('border-radius','24px');
 expect(await form.evaluate(el=>getComputedStyle(el).boxShadow)).not.toBe('none');
 const name=form.getByRole('textbox',{name:'タグ名',exact:true});
 await expect(name).toHaveCSS('border-top-width','0px');
 await expect(name).toHaveCSS('border-radius','16px');
 await expect(name).toHaveCSS('background-color','rgb(237, 241, 236)');
 const save=form.getByRole('button',{name:'タグを保存',exact:true});
 await expect(save).toHaveCSS('background-color','rgb(39, 43, 42)');
 await expect(save).toHaveCSS('color','rgb(248, 250, 247)');
 await expect(save).toHaveCSS('border-radius','999px');
 await form.getByRole('button',{name:'キャンセル',exact:true}).click();
 await expect(form).toHaveCount(0);
 // The quantity note keeps only what the screen itself cannot show.
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();
 await expect(dialog.locator('.quantity-cart .footnote')).toHaveText('数値は今回だけ。');
});
