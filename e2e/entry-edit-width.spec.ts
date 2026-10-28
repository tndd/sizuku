import {test,expect,type Locator} from '@playwright/test';

async function geometry(entry:Locator){
 return entry.evaluate(root=>{
  const bubble=root.querySelector('.bubble')!,paragraph=bubble.querySelector('p')!,button=root.querySelector('.entry-edit')!;
  const rect=bubble.getBoundingClientRect(),edit=button.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(paragraph);
  const lines=[...range.getClientRects()].filter(r=>r.width>0);
  return {width:rect.width,height:rect.height,right:rect.right,lines:lines.length,overlap:lines.some(r=>r.left<edit.right&&r.right>edit.left&&r.top<edit.bottom&&r.bottom>edit.top),overflow:document.documentElement.scrollWidth>innerWidth};
 });
}

for(const width of [320,390,600,1280])test(`medium-short prose keeps its readable width before, during and after edit reveal (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['なぜか良い','1234567890','普通の短い記録']){
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await page.keyboard.press('Escape');
  const entry=page.locator('.journal-entry').first(),bubble=entry.locator('.bubble'),edit=entry.getByRole('button',{name:'この記録を編集'});
  await expect(bubble).toContainText(note);await expect(edit).toHaveCSS('opacity','0');
  const before=await geometry(entry);expect(before.lines).toBe(1);expect(before.overlap).toBe(false);expect(before.overflow).toBe(false);
  const columnRight=await page.locator('.day-heading').first().evaluate(el=>el.getBoundingClientRect().right);expect(before.right).toBeCloseTo(columnRight,1);
  await bubble.click({position:{x:8,y:8}});await expect(edit).toHaveCSS('opacity','1');expect(await geometry(entry)).toEqual(before);
  // Expiry must not reflow any prose, and reopening must still reach the editor.
  await expect(edit).toHaveCSS('opacity','0',{timeout:2500});expect(await geometry(entry)).toEqual(before);
  await bubble.click({position:{x:8,y:8}});await edit.click();const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await expect(dialog).toHaveCount(0);expect(await geometry(entry)).toEqual(before);
 }
});

for(const width of [320,390,600,1280])test(`one- and two-character bubbles follow text width without changing rating-only bars (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['酒','短文','🙂']){
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await page.keyboard.press('Escape');
  const entry=page.locator('.journal-entry').first(),bubble=entry.locator('.bubble'),edit=entry.getByRole('button',{name:'この記録を編集'});
  await expect(bubble).toHaveText(note);
  const measure=()=>entry.evaluate(root=>{
   const bubble=root.querySelector('.bubble')!,text=bubble.querySelector('p')!,button=root.querySelector('.entry-edit')!;
   const b=bubble.getBoundingClientRect(),e=button.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(text);
   return {bubbleWidth:b.width,textWidth:r.getBoundingClientRect().width,bubbleLeft:b.left,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  const before=await measure();
  expect(before.bubbleWidth).toBeCloseTo(before.textWidth+26,0);expect(before.bubbleWidth).toBeLessThan(70);
  expect(before.overflow).toBe(false);
  await bubble.click({position:{x:8,y:8}});await expect(edit).toHaveCSS('opacity','1');expect(await measure()).toEqual(before);
  if(width===390&&note==='酒')await page.screenshot({path:'test-results/journal-compact-single-character-390.png'});
 }
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const bar=page.locator('.journal-entry').first().locator('.entry-rating-bar');
 await expect(bar).toBeVisible();
 const widthOfBar=await bar.evaluate(el=>el.getBoundingClientRect().width);
 const columnWidth=await page.locator('.day-heading').first().evaluate(el=>el.getBoundingClientRect().width);
 expect(widthOfBar).toBeCloseTo(columnWidth*0.33,0);
});
