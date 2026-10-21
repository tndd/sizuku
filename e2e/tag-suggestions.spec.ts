import {test,expect} from '@playwright/test';

test('matching suggestions select an existing tag without replacing prose, then persist on send',async({page})=>{
 await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),suggestions=page.getByRole('group',{name:'入力に一致するタグ'});
 await input.fill('今日は散歩した');await suggestions.getByRole('button',{name:'散歩を追加',exact:true}).click();
 await expect(input).toHaveValue('今日は散歩した');await expect(input).toBeFocused();
 await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toBeVisible();
 await expect(suggestions.getByRole('button',{name:'散歩を追加',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry').last()).toContainText('今日は散歩した');
 await expect(page.locator('.journal-entry').last()).toContainText('散歩');
 await page.reload();await expect(page.locator('.journal-entry').last()).toContainText('散歩');
});

test('composition does not suggest or send, Escape dismisses and ordinary Enter still sends',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'}),panel=page.getByRole('group',{name:'入力に一致するタグ'});
 await input.fill('散');await expect(panel).toBeVisible();
 await input.dispatchEvent('compositionstart');await expect(panel).toHaveCount(0);
 await input.dispatchEvent('keydown',{key:'Enter',keyCode:229,isComposing:true});await expect(input).toHaveValue('散');
 await expect(page.locator('.journal-entry')).toHaveCount(0);
 await input.dispatchEvent('compositionend');await expect(panel).toBeVisible();
 await input.press('Escape');await expect(panel).toHaveCount(0);await expect(input).toBeFocused();
 await input.fill('読書');await expect(panel).toBeVisible();await input.press('Enter');
 await expect(page.locator('.journal-entry')).toHaveCount(1);await expect(input).toHaveValue('');
});

test('mobile suggestion targets and keyboard selection leave send and quantity controls intact',async({page})=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('服薬');
 const button=page.getByRole('group',{name:'入力に一致するタグ'}).getByRole('button',{name:'服薬を追加',exact:true});
 const box=await button.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(44);expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(320);
 await button.focus();await button.press('Enter');await expect(input).toBeFocused();await expect(input).toHaveValue('服薬');
 await expect(page.getByRole('button',{name:'服薬を外す',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'記録を送信',exact:true})).toBeEnabled();
 await expect(page.locator('.journal-entry')).toHaveCount(0);
});

test('adding a suggested tag preserves another selected tag fractional quantity',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択'});
 await dialog.getByRole('button',{name:'服薬',exact:true}).click();await dialog.getByRole('spinbutton',{name:'服薬の数量・強度'}).fill('0.5');
 await dialog.getByRole('button',{name:'完了',exact:true}).click();
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('散歩');
 await page.getByRole('group',{name:'入力に一致するタグ'}).getByRole('button',{name:'散歩を追加',exact:true}).click();
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(dialog.getByRole('spinbutton',{name:'服薬の数量・強度'})).toHaveValue('0.5');
 await expect(dialog.getByRole('spinbutton',{name:'散歩の数量・強度'})).toHaveValue('1');
});

test('suggestions opening and closing preserve bottom alignment under a synthetic keyboard',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{const viewport=new EventTarget();Object.assign(viewport,{height:844,width:390,offsetTop:0,offsetLeft:0,scale:1});Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});});
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('既存の記録');await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await input.focus();await page.evaluate(()=>{Object.assign(visualViewport!,{height:544});visualViewport!.dispatchEvent(new Event('resize'));});
 const gap=()=>page.evaluate(()=>document.querySelector('.composer-wrap')!.getBoundingClientRect().top-document.querySelector('.journal-entry')!.getBoundingClientRect().bottom);
 await input.fill('散歩');await expect(page.getByRole('group',{name:'入力に一致するタグ'})).toBeVisible();
 await expect.poll(gap).toBeGreaterThanOrEqual(8);await expect.poll(gap).toBeLessThan(20);
 await input.press('Escape');await expect(page.getByRole('group',{name:'入力に一致するタグ'})).toHaveCount(0);
 await expect.poll(gap).toBeGreaterThanOrEqual(8);await expect.poll(gap).toBeLessThan(20);
});
