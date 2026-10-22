import {test,expect,type Page} from '@playwright/test';
test.use({hasTouch:true});
// Dispatch exercises application event handling, not OS/browser gesture arbitration.
async function swipe(page:Page,selector='main',points=[[48,120],[85,122],[130,122]]) {
 return await page.locator(selector).first().evaluate((el,points)=>{
  for(let i=0;i<points.length;i++) {
   const touch=new Touch({identifier:1,target:el,clientX:points[i][0],clientY:points[i][1]});
   const end=i===points.length-1;
   const event=new TouchEvent(i===0?'touchstart':end?'touchend':'touchmove',{bubbles:true,cancelable:true,touches:end?[]:[touch],changedTouches:[touch]});
   el.dispatchEvent(event);if(end)return event.defaultPrevented;
  }
 },points);
}
test('mobile inward right swipe opens existing drawer and Escape restores menu focus',async({page})=>{
 await page.goto('/');await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 await swipe(page);const drawer=page.getByRole('dialog',{name:'メニュー',exact:true});await expect(drawer).toHaveAttribute('aria-hidden','false');await expect(drawer.locator('.sidebar')).toBeVisible();await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','true');
 await expect(page.getByRole('navigation').getByRole('button',{name:'記録',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'メニューを開く'})).toBeFocused();
});
test('vertical and leftward swipes, OS edge, inputs and open dialogs are ignored',async({page})=>{
 await page.goto('/');await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 for(const points of [[[48,120],[50,150],[130,150]],[[48,120],[25,120],[130,120]],[[5,120],[50,120],[100,120]]]) {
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


for(const startX of [195,300])test(`right swipe opens from content x=${startX}`,async({page})=>{
 await page.goto('/');await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 await swipe(page,'main',[[startX,160],[startX+32,162],[startX+64,162]]);
 await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','true');
});
test('central short, vertical, slider and editable gestures preserve their own controls',async({page})=>{
 await page.goto('/');const menu=page.getByRole('button',{name:'メニューを開く'});
 await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 for(const points of [[[195,160],[225,160],[258,160]],[[195,160],[198,190],[280,190]]]){await swipe(page,'main',points);await expect(menu).toHaveAttribute('aria-expanded','false');}
 await page.evaluate(()=>{const host=document.createElement('div');host.id='gesture-controls';host.innerHTML='<input type="range" aria-label="swipe fixture slider"><div contenteditable="true">editable</div><div role="slider" tabindex="0">custom slider</div>';document.querySelector('main')!.append(host);});
 for(const selector of ['#gesture-controls input','#gesture-controls [contenteditable]','#gesture-controls [role=slider]']){await swipe(page,selector,[[195,160],[230,160],[275,160]]);await expect(menu).toHaveAttribute('aria-expanded','false');}
});

for(const selector of ['.day-heading span','.bubble p','.entry-tags button'])test(`existing record target ${selector} opens the drawer`,async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await expect(input).toBeVisible();
 await input.fill('散歩');await page.getByRole('button',{name:'散歩を追加',exact:true}).click();
 await input.fill('横スワイプ検証用の記録');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const target=page.locator(selector).first();await expect(target).toBeVisible();
 expect(await swipe(page,selector,[[80,160],[120,162],[160,162]])).toBe(true);
 await expect(page.getByRole('dialog',{name:'メニュー',exact:true})).toHaveAttribute('aria-hidden','false');
});
test('button taps still activate; descendant event stopping does not hide a swipe',async({page})=>{
 await page.goto('/');await expect(page.getByRole('textbox',{name:'記録するひとこと'})).toBeVisible();
 await page.evaluate(()=>{
  const button=document.createElement('button');button.id='swipe-action';button.style.cssText='position:fixed;top:150px;left:80px;width:120px;height:44px;z-index:20';button.innerHTML='<span>操作</span>';button.dataset.clicks='0';
  button.addEventListener('click',()=>button.dataset.clicks=String(Number(button.dataset.clicks)+1));
  for(const name of ['touchstart','touchmove','touchend'])button.addEventListener(name,event=>event.stopPropagation());
  document.querySelector('main')!.append(button);
 });
 expect(await swipe(page,'#swipe-action span',[[80,160],[82,161],[83,161]])).toBe(false);
 await page.locator('#swipe-action').tap();await expect(page.locator('#swipe-action')).toHaveAttribute('data-clicks','1');
 expect(await swipe(page,'#swipe-action span',[[80,160],[120,162],[160,162]])).toBe(true);
 await expect(page.locator('#swipe-action')).toHaveAttribute('data-clicks','1');
 await expect(page.getByRole('dialog',{name:'メニュー',exact:true})).toHaveAttribute('aria-hidden','false');
});
