import {test,expect} from '@playwright/test';
test('picker keeps its accessible name and its footer closes without clearing',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();await expect(dialog.getByRole('heading',{name:'タグを選択',exact:true})).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'タグ・グループを管理',exact:true})).toHaveCount(0);
 // The footer is 閉じる/送信: リセット is gone, and 送信 carries the same
 // availability as the composer's own send button (enabled once ready).
 await expect(dialog.getByRole('button',{name:'リセット',exact:true})).toHaveCount(0);
 const close=dialog.getByRole('button',{name:'閉じる',exact:true}),send=dialog.getByRole('button',{name:'送信',exact:true});
 await expect(close).toBeVisible();await expect(send).toBeEnabled();
 // The note box sits directly above the footer actions. Both boxes are read
 // in one frame: separately fetched boxes can straddle the sheet's entrance
 // motion and disagree about the relative order.
 const actions=dialog.locator('.tag-picker-actions');
 await expect(dialog.locator('.tag-picker-note').getByRole('textbox',{name:'記録するひとこと',exact:true})).toBeVisible();
 const stack=await dialog.evaluate(el=>{const note=el.querySelector('.tag-picker-note')!.getBoundingClientRect(),act=el.querySelector('.tag-picker-actions')!.getBoundingClientRect();return {noteBottom:note.bottom,actionsTop:act.top};});
 expect(stack.noteBottom).toBeLessThanOrEqual(stack.actionsTop+1);
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();await dialog.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('3');
 await expect(dialog.getByRole('button',{name:'散歩',exact:true}).first()).toHaveAttribute('aria-pressed','true');
 const chip=dialog.getByRole('button',{name:'散歩',exact:true}).first().locator('.tag-mark');await expect(chip).toHaveCSS('border-radius','999px');await expect(chip).toHaveCSS('border-top-width','1px');
 const controls=await actions.evaluate(el=>{const [a,b]=[...el.children].map(e=>e.getBoundingClientRect()),box=el.getBoundingClientRect();return {left:a.right,right:b.left,center:(a.left+b.right)/2,container:box.left+box.width/2,border:getComputedStyle(el.children[0]).borderTopWidth};});
 expect(controls.left).toBeLessThan(controls.right);expect(controls.center).toBeCloseTo(controls.container,0);expect(controls.border).toBe('1px');
 // 閉じる clears nothing: the composer keeps the tag and its quantity, and
 // reopening the picker continues from the same selection.
 await close.focus();await page.keyboard.press('Enter');await expect(dialog).toHaveCount(0);await expect(page.locator('.chosen-tags')).toContainText('散歩');await expect(page.locator('.chosen-tags')).toContainText('×3');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();await expect(dialog.getByRole('spinbutton',{name:'散歩の数量・強度'})).toHaveValue('3');await dialog.getByRole('button',{name:'閉じる',exact:true}).click();await expect(dialog).toHaveCount(0);
 await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'タグ',exact:true}).click();await expect(page.locator('.tag-manager')).toBeVisible();
});
test('picker adds a brand-new tag, selects it, and rejects duplicate names',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 const addButton=dialog.getByRole('button',{name:'タグ追加',exact:true});
 await expect(addButton).toBeVisible();
 await addButton.click();
 const form=dialog.getByRole('form',{name:'タグ追加',exact:true});
 await expect(form).toBeVisible();
 const name=form.getByRole('textbox',{name:'タグ名',exact:true});
 await expect(name).toBeFocused();
 await name.fill('瞑想');
 await form.getByRole('combobox',{name:'所属グループ'}).selectOption('生活');
 await expect(form.getByRole('checkbox')).toHaveCount(0);
 await form.getByRole('button',{name:'タグを保存'}).click();
 await expect(form).toHaveCount(0);
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('.quantity-cart')).toContainText('瞑想');
 await expect(dialog.getByRole('button',{name:'瞑想',exact:true})).toHaveAttribute('aria-pressed','true');
 await addButton.click();
 await expect(form).toBeVisible();
 await name.fill('散歩');
 await form.getByRole('button',{name:'タグを保存'}).click();
 await expect(form.getByRole('alert')).toContainText('同じ名前');
 await form.getByRole('button',{name:'キャンセル',exact:true}).click();
 await expect(form).toHaveCount(0);
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 await expect(page.locator('.chosen-tags')).toContainText('瞑想');
 await page.reload();
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'瞑想',exact:true})).toBeVisible();
});
test('editor adds a brand-new tag without closing or reloading the edit session',async({page})=>{
 await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('編集側の追加対象');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();await entry.locator('.bubble').click();await entry.getByRole('button',{name:'この記録を編集'}).click();
 const editor=page.getByRole('dialog',{name:'記録を編集'});await expect(editor).toBeVisible();
 await editor.locator('summary').filter({hasText:'タグ・数量を編集'}).click();
 await editor.getByRole('button',{name:'タグ追加',exact:true}).click();
 const form=editor.getByRole('form',{name:'タグ追加',exact:true});
 await expect(form).toBeVisible();
 await form.getByRole('textbox',{name:'タグ名',exact:true}).fill('編集タグ');
 // A native form submission would reload the page and wipe this marker.
 await page.evaluate(()=>{sessionStorage.setItem('editor-session-marker','alive');});
 await form.getByRole('button',{name:'タグを保存',exact:true}).click();
 await expect(form).toHaveCount(0);
 await expect(editor).toBeVisible();
 expect(await page.evaluate(()=>sessionStorage.getItem('editor-session-marker'))).toBe('alive');
 await expect(editor.locator('.quantity-cart')).toContainText('編集タグ');
 await editor.getByRole('button',{name:'変更を保存',exact:true}).click();
 await expect(editor).toHaveCount(0);
 await expect(entry).toContainText('編集タグ');
 await page.reload();
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'タグを選択',exact:true}).getByRole('button',{name:'編集タグ',exact:true})).toBeVisible();
});
for(const width of [320,360])test(`narrow picker keeps list, add and rating on one aligned row (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();
 await expect(page.locator('.demo-banner')).toContainText('デモ');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();
 // The sheet rises from below (340ms); measure boxes only once it settles,
 // or separately fetched boxes straddle the motion and disagree.
 await expect.poll(()=>dialog.evaluate(el=>Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))).toBe(0);
 const summary=dialog.locator('.all-tag-groups>summary');
 const summaryBox=(await summary.boundingBox())!;
 // The pill never wraps into a tall lump: one 44px line.
 expect(summaryBox.height).toBe(44);
 const addBox=(await dialog.getByRole('button',{name:'タグ追加',exact:true}).boundingBox())!;
 // Summary and the add button share the row without overlapping, centres aligned.
 expect(addBox.height).toBe(44);
 expect(addBox.x).toBeGreaterThanOrEqual(summaryBox.x+summaryBox.width);
 expect(Math.abs((summaryBox.y+summaryBox.height/2)-(addBox.y+addBox.height/2))).toBeLessThan(2);
 const dial=dialog.getByRole('button',{name:/体調を選択：/});
 const dialBox=(await dial.boundingBox())!;
 expect(dialBox.width).toBe(40);expect(dialBox.height).toBe(40);
 // The rating stays on the same row, centre-aligned, at its right end
 // (it used to drop to a segment below the row at this width).
 expect(dialBox.x).toBeGreaterThan(addBox.x+addBox.width);
 expect(Math.abs((summaryBox.y+summaryBox.height/2)-(dialBox.y+dialBox.height/2))).toBeLessThan(2);
 const sheetBox=(await dialog.boundingBox())!;
 expect(sheetBox.x+sheetBox.width-dialBox.x-dialBox.width).toBeLessThanOrEqual(25);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 // The drop-up menu still opens above the dial at this width.
 await dial.click();
 const menu=page.getByRole('group',{name:'体調の選択',exact:true});
 await expect(menu).toBeVisible();
 const menuBox=(await menu.boundingBox())!;
 expect(menuBox.y+menuBox.height).toBeLessThanOrEqual(dialBox.y+1);
});
test('demo picker offers tag creation and keeps the created tag inside the demo session',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();
 await expect(page.locator('.demo-banner')).toContainText('デモ');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 const addButton=dialog.getByRole('button',{name:'タグ追加',exact:true});
 await expect(addButton).toBeVisible();
 await addButton.click();
 const form=dialog.getByRole('form',{name:'タグ追加',exact:true});
 await expect(form).toBeVisible();
 await form.getByRole('textbox',{name:'タグ名',exact:true}).fill('デモ内タグ');
 await form.getByRole('button',{name:'タグを保存'}).click();
 await expect(form).toHaveCount(0);
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('.quantity-cart')).toContainText('デモ内タグ');
 await dialog.locator('summary').filter({hasText:'タグ一覧'}).click();
 await expect(dialog.getByRole('button',{name:'デモ内タグ',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 await page.locator('.demo-banner').getByRole('button',{name:'自分の記録へ',exact:true}).click();
 await expect(page.locator('.demo-banner')).toHaveCount(0);
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'デモ内タグ',exact:true})).toHaveCount(0);
});
test('open tag list spans the sheet width and its chips flow in rows',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();
 await expect(page.locator('.demo-banner')).toContainText('デモ');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();
 // Measure only once the sheet's rise has settled (same rule as above).
 await expect.poll(()=>dialog.evaluate(el=>Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42))).toBe(0);
 await dialog.locator('.all-tag-groups>summary').click();
 // The open transition runs 340ms; give it room to finish before measuring.
 await page.waitForTimeout(500);
 const geo=await dialog.evaluate(el=>{
  const sheet=el.getBoundingClientRect(),cs=getComputedStyle(el);
  const contentW=sheet.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  const list=el.querySelector('.tag-group-list')!.getBoundingClientRect();
  const best=[...el.querySelectorAll('.tag-group-list section')].map(s=>{const tops=[...s.querySelectorAll('.tag-options>button')].map(c=>Math.round(c.getBoundingClientRect().top));return {count:tops.length,firstRow:tops.filter(t=>t===Math.min(...tops)).length};}).sort((a,b)=>b.count-a.count)[0];
  const summary=el.querySelector('.all-tag-groups>summary')!.getBoundingClientRect();
  const add=el.querySelector('.tag-add-button')!.getBoundingClientRect();
  return {contentW,listW:list.width,best,summaryH:summary.height,addH:add.height,sameRow:Math.abs(summary.top-add.top)<2};
 });
 // The open list takes the sheet's content width, not the button's column:
 // even at 320px the largest group puts several chips on its first row
 // instead of stacking them one per line.
 expect(Math.abs(geo.listW-geo.contentW)).toBeLessThanOrEqual(1);
 expect(geo.best.firstRow).toBeGreaterThanOrEqual(2);
 // The button row survives the open state: one 44px line, as when closed.
 expect(geo.summaryH).toBe(44);expect(geo.addH).toBe(44);expect(geo.sameRow).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
