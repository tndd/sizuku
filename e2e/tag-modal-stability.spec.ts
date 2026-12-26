import {test,expect,type Page} from '@playwright/test';

// These exercise our layout/focus contract, not a physical Android/iOS keyboard.
test.beforeEach(async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{
  const viewport=new EventTarget();Object.assign(viewport,{height:844,width:390,offsetTop:0,offsetLeft:0,scale:1});
  Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
 });
 await page.goto('/');
});
async function viewport(page:Page,width:number,height:number){
 await page.evaluate(({width,height})=>{Object.assign(window.visualViewport!,{width,height,offsetTop:0,offsetLeft:0});window.visualViewport!.dispatchEvent(new Event('resize'));},{width,height});
}
async function history(page:Page,count=40){
 await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();
 const records=Array.from({length:count},(_,i)=>({id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,at:new Date(Date.UTC(2026,9,20,0,i*10)).toISOString(),rating:3,ratingExplicit:true,note:`履歴 ${i+1}`,tags:[]}));
 await page.locator('input[type=file]').setInputFiles({name:'modal-history.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'記録',exact:true}).click();
 await expect(page.locator('.sidebar-layer')).toHaveCount(0);await expect(page.locator('.journal-entry')).toHaveCount(count);
}

for(const mode of ['overlay','resize-content'] as const)test(`tag opening holds older-history position during ${mode} keyboard dismissal`,async({page})=>{
 await history(page);
 // The sheet now holds a second box with the same accessible name (it edits
 // the same draft), so while the sheet is open the composer's own field is
 // addressed by element, not by role.
 const input=page.locator('.composer textarea'),plus=page.getByRole('button',{name:'タグを選択',exact:true});
 await input.fill('残す下書き');await input.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(1,3,'backward'));
 if(mode==='resize-content')await page.setViewportSize({width:390,height:544});await viewport(page,390,544);
 await page.waitForTimeout(750);await page.evaluate(()=>window.scrollTo({top:400,behavior:'instant'}));
 const before=await page.evaluate(()=>window.scrollY);
 const anchor=await page.locator('.journal-entry').evaluateAll(nodes=>{const node=nodes.find(el=>el.getBoundingClientRect().bottom>100)!;return {id:(node as HTMLElement).dataset.recordId!,top:node.getBoundingClientRect().top};});
 await plus.click();const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeFocused();await expect(input).not.toBeFocused();await expect(input).toHaveValue('残す下書き');
 expect(await input.evaluate((el:HTMLTextAreaElement)=>[el.selectionStart,el.selectionEnd,el.selectionDirection])).toEqual([1,3,'backward']);
 if(mode==='resize-content')await page.setViewportSize({width:390,height:844});await viewport(page,390,844);
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeCloseTo(before,0);
 await expect.poll(()=>dialog.evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(844,0);
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(plus).toBeFocused();
 await expect.poll(()=>page.locator(`[data-record-id="${anchor.id}"]`).evaluate(el=>el.getBoundingClientRect().top)).toBeCloseTo(anchor.top,0);
 expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight-scrollY)).toBeGreaterThan(100);
});

test('tag modal traps focus, respects IME Escape and restores plus through every close path',async({page})=>{
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),plus=page.getByRole('button',{name:'タグを選択',exact:true});
 await input.fill('保存しない下書き');
 // The footer is 閉じる/送信 now (送信 posts the record, so it is not a
 // close path). Closing without sending is 閉じる's job, and the last tab
 // stop in the trap is 送信. The first tab stop is the datetime button at
 // the right end of the frequent-tags heading (sizuku-37): it precedes
 // the tag list in DOM order.
 for(const action of ['close','escape','backdrop']){
  await plus.click();const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
  const first=dialog.getByRole('button',{name:'日時を指定',exact:true}),close=dialog.getByRole('button',{name:'閉じる',exact:true}),send=dialog.getByRole('button',{name:'送信',exact:true});
  await expect(dialog).toBeFocused();await page.keyboard.press('Tab');await expect(first).toBeFocused();await page.keyboard.press('Shift+Tab');await expect(send).toBeFocused();await page.keyboard.press('Tab');await expect(first).toBeFocused();
  await dialog.dispatchEvent('compositionstart');await first.dispatchEvent('keydown',{key:'Escape',isComposing:true,keyCode:229,bubbles:true});await expect(dialog).toBeVisible();await dialog.dispatchEvent('compositionend');
  if(action==='close')await close.click();else if(action==='escape')await page.keyboard.press('Escape');else await page.locator('.tag-picker-layer').click({position:{x:2,y:2}});
  await expect(dialog).toHaveCount(0);await expect(plus).toBeFocused();await expect(input).toHaveValue('保存しない下書き');
 }
});

test('quantity keyboard and rotation use live viewport without a permanent dead band',async({page})=>{
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await dialog.getByRole('button',{name:'散歩',exact:true}).first().click();const quantity=dialog.getByRole('spinbutton',{name:'散歩の数量・強度'});
 await quantity.focus();await viewport(page,390,544);await quantity.fill('2');
 await expect.poll(()=>dialog.evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(544,0);
 await page.setViewportSize({width:844,height:390});await viewport(page,844,390);
 await expect.poll(()=>dialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})).toBe(true);
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();await expect(page.locator('.chosen-tags')).toContainText('×2');await expect(page.getByRole('button',{name:'タグを選択',exact:true})).toBeFocused();
});

for(const activation of ['pointer','keyboard'] as const)test(`${activation} activation holds a single record and pinned close returns to the start`,async({page})=>{
 await history(page,1);const input=page.getByRole('textbox',{name:'記録するひとこと'}),plus=page.getByRole('button',{name:'タグを選択',exact:true});
 await input.fill('キーボード操作の下書き');await viewport(page,390,544);await page.waitForTimeout(750);
 if(activation==='keyboard'){
  // Tab/focus is allowed to dismiss the keyboard before modal activation. Measure
  // after that native focus change settles, not while the textarea owns its inset.
  await plus.focus();
  await expect.poll(()=>page.locator('.composer-wrap').evaluate(el=>parseFloat((el as HTMLElement).style.getPropertyValue('--keyboard-offset')))).toBe(0);
  await expect.poll(()=>page.evaluate(()=>{
   const chat=document.querySelector('.chat')!,composer=document.querySelector('.composer-wrap')!;
   return parseFloat(getComputedStyle(chat).paddingBottom)-(Math.max(0,innerHeight-composer.getBoundingClientRect().top)+12);
  })).toBeCloseTo(0,0);
 }else await expect(input).toBeFocused();
 const heldBottom=await page.locator('.journal-entry').evaluate(el=>el.getBoundingClientRect().bottom);
 if(activation==='keyboard')await plus.press('Enter');else await plus.click();const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeFocused();await expect(page.locator('.composer-wrap')).not.toHaveClass(/is-editing/);
 await viewport(page,390,844);await expect.poll(()=>dialog.evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(844,0);
 await expect.poll(()=>page.locator('.journal-entry').evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(heldBottom,0);
 await page.keyboard.press('Escape');await expect(plus).toBeFocused();
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);
 const startGap=()=>page.evaluate(()=>{const main=document.querySelector('main')!.getBoundingClientRect();return document.querySelector('.journal-entry')!.getBoundingClientRect().top-main.top;});
 // 先頭の記録は先頭の日カードの中にあり、その上に日の見出しと、
 // カードの外に出た年・月の帯が積み重なる。main 上余白8 + セクションの
 // margin-top 14 + 年帯（先頭だけの余白 年×0.1875 + 年×行高1.2 = 111）
 // + 月帯（年×0.6667 + 月×行高1.2 = 約122.9） + 帯→カードの間14
 // + カード上端の余白20（見出し側の余白と重ならない1つの固定値）
 // + 日見出し（日×行高1 + 下余白4 = 44）= 約333.9。見出しの寸法は
 // 1つの比例系（モック sizuku-33 B段: u=clamp(20px, 4.87vw, 26px)、
 // 年=2.0×日・月=1.449×日・日=2.0u）で、このテストの幅390では
 // 下限が効いて u=20px・年80px・月57.96px・日40px、帯同士の間隔は
 // 年寸法への比例。macOS (Hiragino) では年帯が幅に合わせて約77.7pxへ縮むため
 // 327.6px前後、Linux (Noto) では330.4px前後になる。
 // フォント差（macOS Hiragino / Linux Noto）で数px〜十数px揺れるため
 // 厳密なpx範囲ではなく、見出し帯と日カード見出しの上下に収まっていることを確認する
 await expect.poll(startGap).toBeGreaterThanOrEqual(300);await expect.poll(startGap).toBeLessThan(370);
});

test('resize-content opening keeps captured sheet edge until its bounded settle phase',async({page})=>{
 // Pause at a fixed time safely ahead of the real clock: pauseAt(new Date())
 // races the browser clock and fails with "Cannot fast-forward to the past"
 // on slow hosts.
 await page.clock.install();await page.clock.pauseAt(new Date(Date.now()+60_000));
 await page.setViewportSize({width:390,height:544});await viewport(page,390,544);
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('位置確認');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 // The entrance is a 340ms transform rise; the captured edge is a layout
 // property, so read the bottom with the transform offset removed.
 const edge=()=>dialog.evaluate(el=>Math.round(el.getBoundingClientRect().bottom-new DOMMatrixReadOnly(getComputedStyle(el).transform).m42));
 expect(await edge()).toBe(544);
 await page.setViewportSize({width:390,height:844});await viewport(page,390,844);await page.clock.runFor(16);
 expect(await edge()).toBe(544);
 await page.clock.runFor(900);expect(await edge()).toBe(844);
});

test('normal motion settles once to the live bottom rather than keeping a keyboard-sized gap',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await page.getByRole('textbox',{name:'記録するひとこと'}).fill('移動の確認');await viewport(page,390,544);
 const plus=page.getByRole('button',{name:'タグを選択',exact:true});
 await plus.evaluate(button=>{
  const state=window as unknown as {pickerTransitions:string[];pickerOpeningBottom:number|null};state.pickerTransitions=[];state.pickerOpeningBottom=null;
  document.addEventListener('transitionend',event=>{if(event.target instanceof Element&&event.target.matches('.tag-picker-sheet'))state.pickerTransitions.push((event as TransitionEvent).propertyName);},true);
  // Start dismissal immediately after React's click commit, not after multiple
  // browser round trips that can outlast the 250ms opening window on a busy host.
  // The recorded bottom excludes the entrance transform's offset.
  button.addEventListener('click',()=>setTimeout(()=>{
   const sheet=document.querySelector('.tag-picker-sheet');if(!sheet)return;
   state.pickerOpeningBottom=Math.round(sheet.getBoundingClientRect().bottom-new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42);
   Object.assign(window.visualViewport!,{width:390,height:844,offsetTop:0,offsetLeft:0});window.visualViewport!.dispatchEvent(new Event('resize'));
  },0),{once:true,capture:true});
 });
 await plus.click();const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {pickerOpeningBottom:number|null}).pickerOpeningBottom)).toBe(544);
 await expect.poll(()=>dialog.evaluate(el=>el.getBoundingClientRect().bottom)).toBeCloseTo(844,0);
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {pickerTransitions:string[]}).pickerTransitions.filter(name=>name==='bottom').length)).toBe(1);
 await expect(dialog).not.toHaveClass(/is-settling/);
});
