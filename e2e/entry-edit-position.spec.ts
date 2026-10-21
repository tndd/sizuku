import {test,expect} from '@playwright/test';
for(const width of [320,390,1280])test(`edit target stays next to bubble, separate from time (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 for(const note of ['短文','改行を含む長い記録\n'+('LongUnbrokenText'.repeat(30))]){
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();
  const entry=page.locator('.journal-entry').last();await expect(entry.locator('.bubble')).toContainText(note);
  const geometry=await entry.evaluate(root=>{const rect=(selector:string)=>{const b=root.querySelector(selector)!.getBoundingClientRect();return {left:b.left,right:b.right,width:b.width,height:b.height,cy:(b.top+b.bottom)/2};};return {button:rect('.entry-edit'),bubble:rect('.bubble'),time:rect('time'),dot:rect('.timeline-dot'),overflow:document.documentElement.scrollWidth>innerWidth};});
  expect(geometry.button.width).toBeGreaterThanOrEqual(44);expect(geometry.button.height).toBeGreaterThanOrEqual(44);
  expect(geometry.button.left).toBeGreaterThanOrEqual(geometry.time.right);expect(geometry.button.right).toBeLessThanOrEqual(geometry.bubble.left);
  expect(geometry.bubble.left-geometry.button.right).toBeLessThanOrEqual(5);expect(Math.abs(geometry.button.cy-geometry.bubble.cy)).toBeLessThan(1);
  expect(geometry.dot.right).toBeLessThan(geometry.button.left);expect(geometry.overflow).toBe(false);
  await expect(entry.locator('time')).toHaveAttribute('datetime',/.+/);await entry.getByRole('button',{name:'この記録を編集'}).click();
  const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'キャンセル',exact:true}).click();await expect(entry.locator('.bubble')).toContainText(note);
 }
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();const empty=page.locator('.journal-entry').last();await expect(empty.locator('.entry-rating-bar')).toBeVisible();
 await empty.getByRole('button',{name:'この記録を編集'}).focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog',{name:'記録を編集'})).toBeVisible();
});
