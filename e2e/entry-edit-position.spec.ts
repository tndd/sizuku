import {test,expect} from '@playwright/test';
for(const width of [320,390,600,1280])test(`edit target floats beside content-sized bubble without overlapping time or prose (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['短','短文','🙂','改行を含む長い記録\n'+('LongUnbrokenText'.repeat(30))]){
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();
  const entry=page.locator('.journal-entry').last();await expect(entry.locator('.bubble')).toContainText(note);
  const geometry=await entry.evaluate(root=>{const rect=(selector:string)=>{const b=root.querySelector(selector)!.getBoundingClientRect();return {left:b.left,right:b.right,width:b.width,height:b.height,top:b.top,bottom:b.bottom,cy:(b.top+b.bottom)/2};};return {button:rect('.entry-edit'),bubble:rect('.bubble'),time:rect('time'),dot:rect('.timeline-dot'),overflow:document.documentElement.scrollWidth>innerWidth};});
  if(['短','短文','🙂'].includes(note))expect(geometry.bubble.height).toBeLessThanOrEqual(45);
  expect(geometry.button.width).toBeGreaterThanOrEqual(44);expect(geometry.button.height).toBeGreaterThanOrEqual(44);
  expect(geometry.button.left).toBeGreaterThanOrEqual(geometry.time.right+9.9);
  expect(geometry.button.right).toBeLessThanOrEqual(geometry.bubble.left);
  expect(geometry.bubble.left-geometry.button.right).toBeCloseTo(4,1);
  expect((geometry.button.top+geometry.button.bottom)/2).toBeCloseTo((geometry.bubble.top+geometry.bubble.bottom)/2,1);
  expect(geometry.bubble.left-geometry.time.right).toBeGreaterThanOrEqual(57.9);
  if(note==='短'||note==='🙂')expect(geometry.bubble.width).toBeLessThan(55);
  if(note==='短文')expect(geometry.bubble.width).toBeLessThan(70);
  expect(await entry.evaluate(root=>{const button=root.querySelector('.entry-edit')!.getBoundingClientRect(),node=root.querySelector('.bubble p')!.firstChild!;const range=document.createRange();range.selectNodeContents(node);return [...range.getClientRects()].some(r=>r.left<button.right&&r.right>button.left&&r.top<button.bottom&&r.bottom>button.top);})).toBe(false);
  await entry.locator('.bubble p').evaluate(e=>{(e as HTMLElement).style.fontSize='21px';});
  expect(await entry.evaluate(root=>{const button=root.querySelector('.entry-edit')!.getBoundingClientRect(),node=root.querySelector('.bubble p')!.firstChild!;const range=document.createRange();range.selectNodeContents(node);return [...range.getClientRects()].some(r=>r.left<button.right&&r.right>button.left&&r.top<button.bottom&&r.bottom>button.top);})).toBe(false);
  await entry.locator('.bubble p').evaluate(e=>{(e as HTMLElement).style.removeProperty('font-size');});
  expect(geometry.dot.right).toBeLessThan(geometry.button.left);expect(geometry.overflow).toBe(false);
  await expect(entry.locator('time')).toHaveAttribute('datetime',/.+/);await openEntryEditor(entry);
  const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await expect(entry.locator('.bubble')).toContainText(note);
 }
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();const empty=page.locator('.journal-entry').last();await expect(empty.locator('.entry-rating-bar')).toBeVisible();
 await empty.getByRole('button',{name:'この記録を編集'}).focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog',{name:'記録を編集'})).toBeVisible();
});

async function openEntryEditor(entry:import('@playwright/test').Locator){
 await entry.locator('.bubble,.entry-rating-bar').click({position:{x:8,y:8}});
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
