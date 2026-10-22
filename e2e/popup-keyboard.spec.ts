import {test,expect} from '@playwright/test';

// Synthetic viewport measurements validate our focus/layout contract, not an Android/iOS keyboard.
test.beforeEach(async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{
  const viewport=new EventTarget();Object.assign(viewport,{height:844,width:390,offsetTop:0,offsetLeft:0,scale:1});
  Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
 });
 await page.goto('/');
});
test('pointer open, drag and close keep the existing text focus and composer position',async({page})=>{
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),trigger=page.getByRole('button',{name:/体調を選択：/});
 await input.fill('保持する下書き');
 await page.evaluate(()=>{Object.assign(window.visualViewport!,{height:544});window.visualViewport!.dispatchEvent(new Event('resize'));});
 const offset=()=>page.locator('.composer-wrap').evaluate(el=>getComputedStyle(el).getPropertyValue('--keyboard-offset'));
 await expect.poll(offset).toBe('300px');
 const top=(await page.locator('.composer-wrap').boundingBox())!.y;
 await trigger.click();await expect(input).toBeFocused();await expect.poll(offset).toBe('300px');
 const slider=page.getByRole('slider',{name:'体調',exact:true}),box=(await slider.boundingBox())!;
 await page.mouse.move(box.x+box.width*.1,box.y+box.height/2);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.95,box.y+box.height/2);await page.mouse.up();
 await expect(slider).toHaveValue('5');await expect(input).toBeFocused();
 await page.getByRole('button',{name:'体調の選択を閉じる'}).click();
 await expect(input).toBeFocused();await expect(input).toHaveValue('保持する下書き');
 expect((await page.locator('.composer-wrap').boundingBox())!.y).toBeCloseTo(top,0);
 await trigger.click();await page.keyboard.press('Escape');await expect(input).toBeFocused();
 await page.keyboard.press('Escape');await expect(input).not.toBeFocused();
 await expect.poll(offset).toBe('0px');
});
test('keyboard activation keeps the native range keys and returns focus to the trigger',async({page})=>{
 const trigger=page.getByRole('button',{name:/体調を選択：/});
 await expect(trigger).toBeEnabled();await trigger.focus();await page.keyboard.press('Enter');
 const slider=page.getByRole('slider',{name:'体調',exact:true});await slider.focus();
 await page.keyboard.press('End');await expect(slider).toHaveValue('5');
 await page.keyboard.press('Home');await expect(slider).toHaveValue('1');
 await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
 await expect(page.getByRole('group',{name:'体調の選択',exact:true})).toHaveCount(0);
});
test('Escape closes the mood panel before tag suggestions, but never interrupts composition',async({page})=>{
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),trigger=page.getByRole('button',{name:/体調を選択：/});
 await input.fill('散歩');await expect(page.getByRole('group',{name:'入力に一致するタグ'})).toBeVisible();
 await trigger.click();await page.keyboard.press('Escape');
 await expect(page.getByRole('group',{name:'体調の選択',exact:true})).toHaveCount(0);
 await expect(input).toBeFocused();await expect(page.getByRole('group',{name:'入力に一致するタグ'})).toBeVisible();
 await trigger.click();await input.dispatchEvent('compositionstart');
 await input.dispatchEvent('keydown',{key:'Escape',isComposing:true,keyCode:229,bubbles:true});
 await expect(page.getByRole('group',{name:'体調の選択',exact:true})).toBeVisible();await expect(input).toBeFocused();
 await input.dispatchEvent('compositionend');await page.keyboard.press('Escape');
 await expect(page.getByRole('group',{name:'体調の選択',exact:true})).toHaveCount(0);await expect(input).toHaveValue('散歩');
});
test('closing a captured drag does not turn a later hover into a new drag',async({page})=>{
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),trigger=page.getByRole('button',{name:/体調を選択：/});
 await input.fill('下書き');await trigger.click();
 const slider=page.getByRole('slider',{name:'体調',exact:true}),box=(await slider.boundingBox())!;
 await page.mouse.move(box.x+12,box.y+box.height/2);await page.mouse.down();await expect(slider).toHaveValue('1');
 await page.keyboard.press('Escape');await page.mouse.up();await trigger.click();
 const reopened=(await slider.boundingBox())!;await page.mouse.move(reopened.x+reopened.width-12,reopened.y+reopened.height/2);
 await expect(slider).toHaveValue('1');await expect(input).toBeFocused();
});
