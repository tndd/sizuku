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

test('adding a suggested tag preserves another selected tag quantity',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択'});
 await dialog.getByRole('button',{name:'服薬',exact:true}).click();await dialog.getByRole('spinbutton',{name:'服薬の数量・強度'}).fill('2');
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('散歩');
 await page.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true}).click();
 await page.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true}).click();
 await page.getByRole('group',{name:'入力に一致するタグ'}).getByRole('button',{name:'散歩を追加',exact:true}).click();
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(dialog.getByRole('spinbutton',{name:'服薬の数量・強度'})).toHaveValue('2');
 await expect(dialog.getByRole('spinbutton',{name:'散歩の数量・強度'})).toHaveValue('3');
});

test('suggestions opening and closing preserve top alignment under a synthetic keyboard',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{const viewport=new EventTarget();Object.assign(viewport,{height:844,width:390,offsetTop:0,offsetLeft:0,scale:1});Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});});
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('既存の記録');await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await input.focus();await page.evaluate(()=>{Object.assign(visualViewport!,{height:544});visualViewport!.dispatchEvent(new Event('resize'));});
 const gap=()=>page.evaluate(()=>{const main=document.querySelector('main')!.getBoundingClientRect();return document.querySelector('.journal-entry')!.getBoundingClientRect().top-main.top;});
 await input.fill('散歩');await expect(page.getByRole('group',{name:'入力に一致するタグ'})).toBeVisible();
 // 候補の開閉で入力欄が伸縮しても、先頭固定の記録の位置は動かない。
 // 位置は、先頭の日カードと日の見出し、カードの外に出た年・月の帯の
 // ブロック分。main 上余白8 + セクションの margin-top 14 + 年帯
 // （先頭だけの余白 年×0.1875 + 年×行高1.2 = 111） + 月帯（年×0.6667
 // + 月×行高1.2 = 約122.9） + 帯→カードの間14 + カード上端の余白20
 // （1つの固定値） + 日見出し（日×行高1 + 下余白4 = 44）= 約333.9。
 // 見出しの寸法は1つの比例系（モック sizuku-33 B段: u=clamp(20px,
 // 4.87vw, 26px)、年=2.0×日・月=1.449×日・日=2.0u）で、このテストの
 // 幅390では下限が効いて u=20px・年80px・月57.96px・日40px、
 // 帯同士の間隔は年寸法への比例。macOS (Hiragino) では年帯が約77.7pxへ縮む。
 await expect.poll(gap).toBeGreaterThanOrEqual(325);await expect.poll(gap).toBeLessThan(335);
 await input.press('Escape');await expect(page.getByRole('group',{name:'入力に一致するタグ'})).toHaveCount(0);
 await expect.poll(gap).toBeGreaterThanOrEqual(325);await expect.poll(gap).toBeLessThan(335);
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
 await page.goto('/');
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

test('suggestion +/- are provisional and the chosen quantity survives save and reload',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('朝に散歩した。 散');
 const plus=page.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true}),minus=page.getByRole('button',{name:'散歩の候補数量を1減らす',exact:true}),count=page.getByLabel('散歩の候補数量',{exact:true});
 await expect(count).toHaveText('1');await expect(minus).toBeDisabled();
 await plus.click();await plus.click();await minus.click();await expect(count).toHaveText('2');
 await expect(input).toHaveValue('朝に散歩した。 散');await expect(input).toBeFocused();
 await expect(page.locator('.chosen-tags')).toHaveCount(0);await expect(page.locator('.journal-entry')).toHaveCount(0);
 await page.getByRole('button',{name:'散歩を追加',exact:true}).click();
 await expect(input).toHaveValue('朝に散歩した。 ');await expect(page.locator('.chosen-tags')).toContainText('×2');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry .tag-mark')).toContainText('×2');
 await page.reload();await expect(page.locator('.journal-entry .tag-mark')).toContainText('×2');await expect(page.locator('.journal-entry')).toContainText('朝に散歩した。');
});

test('candidate counts support keyboard +/- and selecting without submitting',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('散');
 const plus=page.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true});await plus.focus();await plus.press('Enter');await expect(plus).toBeFocused();await plus.press('Space');
 const minus=page.getByRole('button',{name:'散歩の候補数量を1減らす',exact:true});await minus.focus();await minus.press('Space');await expect(page.getByLabel('散歩の候補数量',{exact:true})).toHaveText('2');
 const select=page.getByRole('button',{name:'散歩を追加',exact:true});await select.focus();await select.press('Enter');
 await expect(input).toHaveValue('');await expect(input).toBeFocused();await expect(page.locator('.chosen-tags')).toContainText('×2');await expect(page.locator('.journal-entry')).toHaveCount(0);
});

test('draft edits reset provisional counts and stale +/- cannot change a new query',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('散');
 const plus=page.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true}),count=page.getByLabel('散歩の候補数量',{exact:true});
 await plus.click();await expect(count).toHaveText('2');await input.fill('残す本文 散');await expect(count).toHaveText('1');
 await plus.dispatchEvent('pointerdown',{pointerId:1,pointerType:'mouse'});await input.fill('新しい本文 散');await plus.dispatchEvent('click',{detail:1});
 await expect(count).toHaveText('1');await expect(input).toHaveValue('新しい本文 散');await plus.click();await expect(count).toHaveText('2');
 await input.dispatchEvent('compositionstart');await expect(plus).toHaveCount(0);await input.dispatchEvent('compositionend');
 await page.getByRole('button',{name:'散歩を追加',exact:true}).click();await expect(input).toHaveValue('新しい本文 ');await expect(page.locator('.chosen-tags')).toContainText('×2');
});

test.describe('touch candidate quantity',()=>{
 test.use({hasTouch:true});
 test('touch +/- stay within 320px and do not close or submit the composer',async({page})=>{
  await page.setViewportSize({width:320,height:740});await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('散');
  const plus=page.getByRole('button',{name:'散歩の候補数量を1増やす',exact:true});await plus.tap();
  await expect(input).toHaveValue('散');await expect(input).toBeFocused();await expect(page.getByLabel('散歩の候補数量',{exact:true})).toHaveText('2');
  for(const button of await page.locator('.suggestion-option>button').all()){const box=await button.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(44);expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(320);}
  await expect(page.locator('.composer-wrap')).toHaveClass(/is-editing/);await expect(page.locator('.journal-entry')).toHaveCount(0);
  await page.getByRole('button',{name:'散歩を追加',exact:true}).tap();await expect(input).toHaveValue('');await expect(page.locator('.chosen-tags')).toContainText('×2');
 });
});

test('suggestion count is always enabled for a saved tag and stored with the tag',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'タグ',exact:true}).click();await page.getByRole('button',{name:'タグを追加',exact:true}).click();
 const form=page.getByRole('form',{name:'タグの編集'});await form.getByRole('textbox',{name:'タグ名',exact:true}).fill('Coffee');await form.getByRole('button',{name:'タグを保存'}).click();await expect(form).toHaveCount(0);await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('ＣＯＦ');await page.getByRole('button',{name:'Coffeeの候補数量を1増やす',exact:true}).click();await expect(page.getByLabel('Coffeeの候補数量',{exact:true})).toHaveText('2');await expect(input).toHaveValue('ＣＯＦ');
 await page.getByRole('button',{name:'Coffeeを追加',exact:true}).click();await expect(input).toHaveValue('');await expect(page.locator('.chosen-tags')).toContainText('×2');await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry .tag-mark')).toContainText('×2');await page.reload();await expect(page.locator('.journal-entry .tag-mark')).toContainText('×2');
});

test('long suggestion labels wrap without clipping quantity controls at 320px',async({page})=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'タグ',exact:true}).click();await page.getByRole('button',{name:'タグを追加',exact:true}).click();
 const name='ABCDEFGHIJKLMNOPQRSTUVWXYZ1234',form=page.getByRole('form',{name:'タグの編集'});await form.getByRole('textbox',{name:'タグ名',exact:true}).fill(name);await form.getByRole('button',{name:'タグを保存'}).click();await expect(form).toHaveCount(0);await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('ABC');const option=page.locator('.suggestion-option');await expect(option).toHaveCount(1);
 const geometry=await option.evaluate(el=>{const row=el.getBoundingClientRect();return {row:{left:row.left,right:row.right},width:el.clientWidth,scrollWidth:el.scrollWidth,items:[...el.querySelectorAll('button,output,.tag-label')].map(x=>{const r=x.getBoundingClientRect();return {tag:x.tagName,left:r.left,right:r.right,height:r.height,width:x.clientWidth,scrollWidth:x.scrollWidth};})};});
 expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.width);for(const item of geometry.items){expect(item.left).toBeGreaterThanOrEqual(0);expect(item.right).toBeLessThanOrEqual(320);expect(item.scrollWidth).toBeLessThanOrEqual(item.width);if(item.tag==='BUTTON')expect(item.height).toBeGreaterThanOrEqual(44);}
 await page.getByRole('button',{name:name+'の候補数量を1増やす',exact:true}).click();await expect(page.getByLabel(name+'の候補数量',{exact:true})).toHaveText('2');await page.screenshot({path:'test-results/integrated-long-label.png'});await page.getByRole('button',{name:name+'を追加',exact:true}).click();await expect(input).toHaveValue('');await expect(page.locator('.chosen-tags')).toContainText('×2');
});
