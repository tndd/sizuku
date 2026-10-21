import {test,expect,type Page} from '@playwright/test';
test.use({hasTouch:true});
// Dispatch exercises application event handling, not OS/browser gesture arbitration.
async function swipe(page:Page,selector='main',points=[[48,120],[85,122],[130,122]]) {
 await page.locator(selector).first().evaluate((el,points)=>{
  for(let i=0;i<points.length;i++) {
   const touch=new Touch({identifier:1,target:el,clientX:points[i][0],clientY:points[i][1]});
   const end=i===points.length-1;
   el.dispatchEvent(new TouchEvent(i===0?'touchstart':end?'touchend':'touchmove',{bubbles:true,cancelable:true,touches:end?[]:[touch],changedTouches:[touch]}));
  }
 },points);
}
test('mobile inward right swipe opens existing drawer and Escape restores menu focus',async({page})=>{
 await page.goto('/');await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 await swipe(page);const drawer=page.getByRole('dialog',{name:'メニュー',exact:true});await expect(drawer).toHaveAttribute('aria-hidden','false');await expect(drawer.locator('.sidebar')).toBeVisible();await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','true');
 await expect(page.getByRole('navigation').getByRole('button',{name:'記録',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'メニューを開く'})).toBeFocused();
});
test('vertical and leftward swipes, OS edge, middle, inputs and open dialogs are ignored',async({page})=>{
 await page.goto('/');await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 for(const points of [[[48,120],[50,150],[130,150]],[[48,120],[25,120],[130,120]],[[5,120],[50,120],[100,120]],[[120,120],[160,120],[200,120]]]) {
  await swipe(page,'main',points);await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
 }
 await page.evaluate(()=>{const rail=document.createElement('div');rail.id='horizontal-test';rail.style.cssText='width:100px;overflow-x:auto';rail.innerHTML='<div style="width:300px">Scrollable content</div>';document.querySelector('main')!.append(rail);});
 await swipe(page,'#horizontal-test');await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
 await page.evaluate(()=>{const selection=window.getSelection()!;const range=document.createRange();range.selectNodeContents(document.querySelector('#horizontal-test')!);selection.removeAllRanges();selection.addRange(range);});
 await swipe(page);await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
 await page.evaluate(()=>window.getSelection()?.removeAllRanges());
 await swipe(page,'textarea');await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await swipe(page,'[role=dialog]');await expect(page.getByRole('dialog',{name:'メニュー',exact:true})).toHaveCount(0);
});
test('desktop touch viewport does not open drawer',async({page})=>{
 await page.setViewportSize({width:1200,height:900});await page.goto('/');
 await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();await swipe(page);
 await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
});
