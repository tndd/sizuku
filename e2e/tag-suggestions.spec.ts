import {test,expect} from '@playwright/test';

test('matching suggestions consume only the matched mention and persist the remaining prose and tag',async({page})=>{
 await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),suggestions=page.getByRole('group',{name:'入力に一致するタグ'});
 await input.fill('今日は散歩した');await suggestions.getByRole('button',{name:'散歩を追加',exact:true}).click();
 await expect(input).toHaveValue('今日はした');await expect(input).toBeFocused();
 await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toBeVisible();
 await expect(suggestions.getByRole('button',{name:'散歩を追加',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry').last()).toContainText('今日はした');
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
 await button.focus();await button.press('Enter');await expect(input).toBeFocused();await expect(input).toHaveValue('');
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


for(const [before,after] of [
 ['散',''],['歩',''],['散歩 散歩','散歩 '],['朝に散歩した。 散','朝に散歩した。 '],
 ['本文\n「散」、','本文\n「」、'],
])test(`selection removes only the query: ${JSON.stringify(before)}`,async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill(before);await page.getByRole('button',{name:'散歩を追加',exact:true}).click();
 await expect(input).toHaveValue(after);await expect(input).toBeFocused();
 await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toBeVisible();
 await expect(page.locator('.journal-entry')).toHaveCount(0);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await expect(page.locator('.journal-entry').last()).toContainText('散歩');
 await page.reload();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await expect(page.locator('.journal-entry').last()).toContainText('散歩');
});

test('selection translates cursor ranges and supports Space without submitting',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('前 散歩 後');
 await input.evaluate((element:HTMLTextAreaElement)=>element.setSelectionRange(5,6,'backward'));
 const button=page.getByRole('button',{name:'散歩を追加',exact:true});
 await button.focus();await button.press('Space');await expect(input).toHaveValue('前  後');await expect(input).toBeFocused();
 expect(await input.evaluate((element:HTMLTextAreaElement)=>[element.selectionStart,element.selectionEnd,element.selectionDirection])).toEqual([3,4,'backward']);
 await expect(page.locator('.journal-entry')).toHaveCount(0);
 await page.keyboard.type('次');await expect(input).toHaveValue('前  次');
});

test('a pointer selection captured before a draft change cannot consume the newer text',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('散');const button=page.getByRole('button',{name:'散歩を追加',exact:true});
 await button.dispatchEvent('pointerdown',{pointerId:1,pointerType:'mouse'});
 await input.fill('残す本文 散歩');await button.dispatchEvent('click',{detail:1});
 await expect(input).toHaveValue('残す本文 散歩');await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toHaveCount(0);
 await button.click();await expect(input).toHaveValue('残す本文 ');await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toBeVisible();
 await input.fill('新しい本文 散');await expect(page.getByRole('button',{name:'散歩を追加',exact:true})).toHaveCount(0);
 await expect(input).toHaveValue('新しい本文 散');
});

test('fullwidth query consumes raw input and preserves earlier body text',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'タグ',exact:true}).click();
 await page.getByRole('button',{name:'タグを追加',exact:true}).click();
 const form=page.getByRole('form',{name:'タグの編集'});
 await form.getByRole('textbox',{name:'タグ名',exact:true}).fill('Coffee');
 await form.getByRole('button',{name:'タグを保存'}).click();await expect(form).toHaveCount(0);
 await page.reload();
 const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('😀 Coffeeを飲んだ。 ＣＯＦ');
 await input.dispatchEvent('compositionstart');await expect(page.getByRole('button',{name:'Coffeeを追加',exact:true})).toHaveCount(0);
 await input.dispatchEvent('compositionend');await page.getByRole('button',{name:'Coffeeを追加',exact:true}).click();
 await expect(input).toHaveValue('😀 Coffeeを飲んだ。 ');await expect(input).toBeFocused();
 expect(await input.evaluate((element:HTMLTextAreaElement)=>element.selectionStart)).toBe('😀 Coffeeを飲んだ。 '.length);
 await expect(page.getByRole('button',{name:'Coffeeを外す',exact:true})).toBeVisible();
});

test.describe('touch suggestion selection',()=>{
 test.use({hasTouch:true});
 test('tap consumes the query without closing the composer or submitting',async({page})=>{
  await page.setViewportSize({width:320,height:740});await page.goto('/');
  const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('本文 散');
  await page.getByRole('button',{name:'散歩を追加',exact:true}).tap();
  await expect(input).toHaveValue('本文 ');await expect(input).toBeFocused();
  await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toBeVisible();
  await expect(page.locator('.journal-entry')).toHaveCount(0);await expect(page.locator('.composer-wrap')).toHaveClass(/is-editing/);
 });
});


test('a pointer snapshot for another button never selects the wrong tag',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('散歩 読書');
 await page.getByRole('button',{name:'散歩を追加',exact:true}).dispatchEvent('pointerdown',{pointerId:1,pointerType:'mouse'});
 await page.getByRole('button',{name:'読書を追加',exact:true}).dispatchEvent('click',{detail:1});
 await expect(input).toHaveValue('散歩 ');
 await expect(page.getByRole('button',{name:'読書を外す',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'散歩を外す',exact:true})).toHaveCount(0);
});
