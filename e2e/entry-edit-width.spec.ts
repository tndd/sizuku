import {test,expect,type Locator} from '@playwright/test';

async function geometry(entry:Locator){
 return entry.evaluate(root=>{
  const bubble=root.querySelector('.bubble')!,paragraph=bubble.querySelector('p')!,button=bubble.querySelector('button')!;
  const rect=bubble.getBoundingClientRect(),edit=button.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(paragraph);
  const lines=[...range.getClientRects()].filter(r=>r.width>0);
  const time=root.querySelector('time')!.getBoundingClientRect();
  return {width:rect.width,height:rect.height,right:rect.right,lines:lines.length,textWidth:lines.length===1?lines[0].width:0,editGap:rect.left-edit.right,timeGap:edit.left-time.right,overlap:lines.some(r=>r.left<edit.right&&r.right>edit.left&&r.top<edit.bottom&&r.bottom>edit.top),overflow:document.documentElement.scrollWidth>innerWidth};
 });
}

for(const width of [320,390,600,1280])test(`medium-short prose keeps its readable width before, during and after edit reveal (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['酒','短文','なぜか良い','1234567890','普通の短い記録']){
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await page.keyboard.press('Escape');
  const entry=page.locator('.journal-entry').last(),bubble=entry.locator('.bubble'),edit=entry.getByRole('button',{name:'この記録を編集'});
  await expect(bubble).toContainText(note);await expect(edit).toHaveCSS('opacity','0');
  const before=await geometry(entry);expect(before.lines).toBe(1);expect(before.overlap).toBe(false);expect(before.overflow).toBe(false);
  expect(before.width).toBeCloseTo(before.textWidth+24,0);expect(before.editGap).toBeCloseTo(4,1);expect(before.timeGap).toBeGreaterThanOrEqual(9.9);
  if(note==='酒')expect(before.width).toBeLessThan(55);
  const composerRight=await page.locator('.composer').evaluate(el=>el.getBoundingClientRect().right);expect(before.right).toBeCloseTo(composerRight,1);
  await bubble.click({position:{x:8,y:8}});await expect(edit).toHaveCSS('opacity','1');expect(await geometry(entry)).toEqual(before);
  // Expiry must not reflow any prose, and reopening must still reach the editor.
  await expect(edit).toHaveCSS('opacity','0',{timeout:2500});expect(await geometry(entry)).toEqual(before);
  await bubble.click({position:{x:8,y:8}});await edit.click();const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await expect(dialog).toHaveCount(0);expect(await geometry(entry)).toEqual(before);
 }
});
