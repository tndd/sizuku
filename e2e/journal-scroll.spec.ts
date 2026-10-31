import {test,expect,type Page} from '@playwright/test';
async function seed(page:Page,count:number){
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{
  const viewport=new EventTarget();
  Object.assign(viewport,{height:844,width:390,offsetTop:0,offsetLeft:0,scale:1});
  Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();
 const records=Array.from({length:count},(_,i)=>({id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,at:new Date(Date.UTC(2026,9,20,0,i*10)).toISOString(),rating:3,ratingExplicit:true,note:`記録 ${i+1}`,tags:[]}));
 await page.locator('input[type=file]').setInputFiles({name:'scroll.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'記録',exact:true}).click();
 await expect(page.locator('.sidebar-layer')).toHaveCount(0);
 await expect(page.locator('.journal-entry')).toHaveCount(Math.min(count,100));
}
async function keyboard(page:Page,height:number,offsetTop=0){
 await page.evaluate(({height,offsetTop})=>{Object.assign(window.visualViewport!,{height,offsetTop});window.visualViewport!.dispatchEvent(new Event('resize'));},{height,offsetTop});
}
// Synthetic viewport tests exercise our layout logic, not a native mobile keyboard.
// The list is anchored at its start: the first day section keeps a fixed gap
// below the header whatever the keyboard does. The gap is derived from the
// layout: main's 8px top padding plus the section's 14px margin (mock
// sizuku-29 plan A spacing), so the section top sits 22px below main's top.
// The section top is its year band block: the bands sit outside the card
// (2026-10-31), so the first thing below the header is the band, not the
// card face.
for(const count of [1,30])test(`journal top alignment and keyboard movement (${count} records)`,async({page})=>{
 await seed(page,count);
 const measure=()=>page.evaluate(()=>{const main=document.querySelector('main')!.getBoundingClientRect();return document.querySelector('.day-section')!.getBoundingClientRect().top-main.top;});
 await expect.poll(measure).toBeGreaterThanOrEqual(20);await expect.poll(measure).toBeLessThanOrEqual(24);
 await page.getByRole('textbox',{name:'記録するひとこと'}).focus();
 await keyboard(page,544);
 await expect.poll(measure).toBeGreaterThanOrEqual(20);await expect.poll(measure).toBeLessThanOrEqual(24);
 await keyboard(page,844);
 await page.getByRole('textbox',{name:'記録するひとこと'}).blur();
 await expect.poll(measure).toBeGreaterThanOrEqual(20);await expect.poll(measure).toBeLessThanOrEqual(24);
});
test('older record reading follows keyboard and restores the user-adjusted position',async({page})=>{
 await seed(page,40);
 const scrollY=()=>page.evaluate(()=>window.scrollY);
 // Keyboard following is asynchronous anchoring: wait for each position to
 // settle and allow a couple of pixels of layout rounding instead of fixed
 // sleeps and exact positions, which flaked on loaded hosts.
 const settled=async()=>{await expect.poll(async()=>{const a=await scrollY();await page.waitForTimeout(120);return (await scrollY())-a;}).toBe(0);return scrollY();};
 await page.getByRole('textbox',{name:'記録するひとこと'}).focus();
 await settled();
 await page.evaluate(()=>window.scrollTo(0,400));
 const before=await settled();
 await keyboard(page,544);
 await expect.poll(async()=>Math.abs((await scrollY())-(before+300))).toBeLessThanOrEqual(2);
 await page.evaluate(()=>window.scrollBy(0,100));
 await settled();
 await keyboard(page,844);
 await expect.poll(async()=>Math.abs((await scrollY())-(before+100))).toBeLessThanOrEqual(2);
});
test('composer tags and orientation retain the end; other screens are not anchored',async({page})=>{
 await seed(page,30);
 // The retained end is the last day card's bottom: the last entry sits a
 // spec'd 20px above it inside the card (mock sizuku-29 plan A spacing).
 const measure=()=>page.evaluate(()=>{const cards=document.querySelectorAll('.day-card');return document.querySelector('.composer-wrap')!.getBoundingClientRect().top-cards[cards.length-1].getBoundingClientRect().bottom;});
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).first().click();
 await page.getByRole('button',{name:'閉じる',exact:true}).click();
 await expect.poll(measure).toBeLessThan(20);
 await page.setViewportSize({width:844,height:390});await keyboard(page,390);
 await expect.poll(measure).toBeGreaterThanOrEqual(8);await expect.poll(measure).toBeLessThan(20);
 await page.setViewportSize({width:1280,height:900});await keyboard(page,900);
 await expect.poll(measure).toBeLessThan(20);
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'カレンダー',exact:true}).click();
 await expect(page.locator('.composer-wrap')).toHaveCount(0);
 await expect(page.locator('main.journal-main')).toHaveCount(0);
 await page.evaluate(()=>window.scrollTo(0,100));
 const position=await page.evaluate(()=>window.scrollY);await keyboard(page,500);
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(position);
});

test('new record follows the end when the visible window remains capped at 100',async({page})=>{
 await seed(page,110);
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('新しい末尾');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(100);
 await expect(page.locator('.journal-entry').last()).toContainText('新しい末尾');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight-window.scrollY)).toBeLessThan(2);
});
