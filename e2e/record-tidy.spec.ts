import {test,expect} from '@playwright/test';

// Design unification, record unit: the record screen wears the same
// floating screen-name pill as the other screens, the editor's tag
// browser matches the picker sheet's form, and the in-picker tag
// creation form shares the tag manager's form grammar.
test('record screen header shows the floating screen-name pill like other screens',async({page})=>{
 await page.goto('/');
 const pill=page.getByRole('heading',{name:'記録',exact:true});
 await expect(pill).toBeVisible();
 // The pill sits beside the menu button, and the retired display-mode menu is gone.
 const boxes=await page.evaluate(()=>{
  const menu=document.querySelector('header .icon')!.getBoundingClientRect();
  const h1=document.querySelector('header h1')!.getBoundingClientRect();
  return {menuRight:menu.right,pillLeft:h1.left,pillTop:h1.top,menuTop:menu.top};
 });
 expect(boxes.pillLeft).toBeGreaterThanOrEqual(boxes.menuRight);
 expect(Math.abs(boxes.pillTop-boxes.menuTop)).toBeLessThan(10);
 await expect(page.getByRole('button',{name:'表示設定',exact:true})).toHaveCount(0);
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
 // The all-tags summary is rendered as a 44px-tall interactive pill bar.
 const summary=editor.locator('.all-tag-groups>summary');
 await expect(summary).toBeVisible();
 expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 // Chips remain visible inside the editor browser.
 const chip=editor.getByRole('button',{name:'散歩',exact:true}).first().locator('.tag-mark');
 await expect(chip).toBeVisible();
});

test('picker add form shares the tag manager form grammar and the quantity note is trimmed',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await dialog.getByRole('button',{name:'タグ追加',exact:true}).click();
 const form=dialog.getByRole('form',{name:'タグ追加',exact:true});
 await expect(form).toBeVisible();
 const name=form.getByRole('textbox',{name:'タグ名',exact:true});
 await expect(name).toBeVisible();
 const save=form.getByRole('button',{name:'タグを保存',exact:true});
 await expect(save).toBeVisible();
 await expect(save).toBeEnabled();
 await form.getByRole('button',{name:'キャンセル',exact:true}).click();
 await expect(form).toHaveCount(0);
 // The quantity note keeps only what the screen itself cannot show.
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();
 await expect(dialog.locator('.quantity-cart .footnote')).toHaveText('数値は今回だけ。');
});
