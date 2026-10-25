import {test,expect,type Page} from '@playwright/test';

// Regression coverage for the record editor on narrow screens: the picker
// column is narrower than the composer sheet (the rating meter shares its
// row), which used to squeeze the all-tags details into a sliver beside the
// fixed add button and crush each chosen tag's mark beside its stepper
// until the label stacked one character per line.
async function openEditorWithLongTags(page:Page){
 await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('狭幅の編集対象');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();
 await entry.locator('.bubble').click();
 await entry.getByRole('button',{name:'この記録を編集'}).click();
 const editor=page.getByRole('dialog',{name:'記録を編集'});
 await expect(editor).toBeVisible();
 await editor.locator('summary').filter({hasText:'タグ・数量を編集'}).click();
 for(const name of ['フェントステープ','バファリン']){
  await editor.getByRole('button',{name:'新たなタグ追加',exact:true}).click();
  const form=editor.getByRole('form',{name:'新たなタグ追加',exact:true});
  await form.getByRole('textbox',{name:'タグ名',exact:true}).fill(name);
  await form.getByRole('button',{name:'タグを保存'}).click();
  await expect(form).toHaveCount(0);
 }
 await editor.getByRole('spinbutton',{name:'フェントステープの数量・強度'}).fill('2');
 return editor;
}

for(const width of [320,360])test(`editor tag rows stay readable at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});
 const editor=await openEditorWithLongTags(page);
 const rows=await editor.locator('.quantity-row').evaluateAll(rows=>rows.map(row=>{
  const mark=row.querySelector('.tag-mark')!.getBoundingClientRect();
  const label=row.querySelector('.tag-label')!.getBoundingClientRect();
  const stepper=row.querySelector('.quantity-stepper')!.getBoundingClientRect();
  return {labelH:label.height,stepperW:stepper.width,stepperBelow:stepper.top>=mark.bottom-1};
 }));
 expect(rows).toHaveLength(2);
 for(const row of rows){
  // A single line of 13px text at line-height 1.5 is 19.5px tall; a label
  // wrapped into a vertical stack is far taller.
  expect(row.labelH).toBeLessThanOrEqual(20);
  // The stepper keeps its fixed width and moves below the mark instead of
  // crushing it.
  expect(row.stepperW).toBeGreaterThanOrEqual(110);
  expect(row.stepperBelow).toBe(true);
 }
 // The stepper still works from its new line.
 await editor.getByRole('button',{name:'バファリンを1増やす'}).click();
 await expect(editor.getByRole('spinbutton',{name:'バファリンの数量・強度'})).toHaveValue('2');
 // The all-tags summary text fits inside the details (no overflow under
 // the add button) now that the details spans the full picker width.
 const allTags=await editor.locator('.all-tag-groups').evaluate(el=>{
  const summary=el.querySelector('summary')!;
  return {scrollW:summary.scrollWidth,clientW:summary.clientWidth};
 });
 expect(allTags.scrollW).toBeLessThanOrEqual(allTags.clientW+1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('editor tag rows keep the wide layout at 390px',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const editor=await openEditorWithLongTags(page);
 // The add button still sits beside the all-tags summary, not under it.
 const row=await editor.locator('.all-tags-row').evaluate(el=>{
  const summary=el.querySelector('.all-tag-groups>summary')!.getBoundingClientRect();
  const button=el.querySelector('.tag-add-button')!.getBoundingClientRect();
  return {beside:Math.abs(button.top-summary.top)<44&&button.left>summary.left};
 });
 expect(row.beside).toBe(true);
 // A chosen tag's stepper still shares its mark's line.
 const quantity=await editor.locator('.quantity-row').first().evaluate(row=>{
  const mark=row.querySelector('.tag-mark')!.getBoundingClientRect();
  const stepper=row.querySelector('.quantity-stepper')!.getBoundingClientRect();
  return {sameLine:stepper.top<mark.bottom&&stepper.bottom>mark.top};
 });
 expect(quantity.sameLine).toBe(true);
});
