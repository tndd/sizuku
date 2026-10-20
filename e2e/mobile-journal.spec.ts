import {test,expect} from '@playwright/test';

async function navigate(page:import('@playwright/test').Page,label:string){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();await expect(page.locator('.sidebar-layer')).toHaveCount(0);}

test('twenty tags wrap independently of a short bubble and keep group icons and ungrouped hashes',async({page})=>{
 await page.goto('/');await navigate(page,'設定');
 const tags=Array.from({length:20},(_,i)=>`確認タグ${i+1}`),catalog={revision:0,groups:['生活','未分類'],groupStyles:{生活:{color:'teal',icon:'coffee'}},tags:tags.map((name,i)=>({name,group:i%2?'未分類':'生活',archived:false,quantified:false,unit:''}))};
 const records=[{id:'00000000-0000-4000-8000-000000000001',at:'2026-10-19T10:00:00+09:00',rating:5,ratingExplicit:true,note:'短い本文',tags,quantities:{[tags[0]]:2.5}},
 {id:'00000000-0000-4000-8000-000000000002',at:'2026-10-19T10:05:00+09:00',rating:3,ratingExplicit:false,note:'',tags},
 {id:'00000000-0000-4000-8000-000000000003',at:'2026-10-19T10:10:00+09:00',rating:2,ratingExplicit:true,note:'',tags:[]}];
 await page.locator('input[type=file]').setInputFiles({name:'synthetic-layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags,catalog}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();await navigate(page,'記録');
 const first=page.locator('.journal-entry').first();await expect(first.locator('.entry-tags button')).toHaveCount(20);await expect(first.locator('.entry-tags svg')).toHaveCount(10);await expect(first.locator('.entry-tags .tag-hash')).toHaveCount(10);
 const bounds=await first.evaluate(el=>({bubble:el.querySelector('.bubble')!.getBoundingClientRect().width,tags:el.querySelector('.entry-tags')!.getBoundingClientRect().width}));expect(bounds.tags).toBeGreaterThan(bounds.bubble*2);
 await expect(first.locator('.tag-mark').first()).toContainText('×2.5');
 for(const dark of [false,true]){if(dark){await navigate(page,'設定');await page.getByRole('button',{name:'ダーク',exact:true}).click();await navigate(page,'記録');}await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:`test-results/mobile-many-tags-${dark?'dark':'light'}.png`,fullPage:true});}
 await page.setViewportSize({width:320,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/mobile-many-tags-320.png',fullPage:true});
});

test('search suggests tags, combines a tag with text and opens the original day',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('風の気持ちよい朝');await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).click();await page.getByRole('button',{name:'完了',exact:true}).click();await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await input.fill('朝の読書');await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await navigate(page,'検索');const query=page.getByRole('searchbox',{name:'ことば・タグを検索'});await expect(page.locator('.frequent-tags')).toContainText('散歩');
 await query.fill('散');await expect(page.getByRole('region',{name:'タグの候補'})).toBeVisible();await page.getByRole('region',{name:'タグの候補'}).getByRole('button',{name:/散歩/}).click();await expect(page.locator('.search-result')).toHaveCount(1);
 await query.fill('朝');await expect(page.locator('.search-result')).toHaveCount(1);await expect(page.locator('.search-result')).toContainText('風の気持ちよい朝');
 await page.getByRole('button',{name:/の記録を開く/}).click();await expect(page.locator('.chat')).toContainText('風の気持ちよい朝');await page.getByRole('button',{name:'‹ 検索結果に戻る'}).click();await expect(query).toHaveValue('朝');
 await query.fill('存在しない語');await expect(page.locator('.search-empty')).toBeVisible();
 await page.screenshot({path:'test-results/search-empty.png'});
});

test('visual viewport keyboard inset animates the composer and outside tap preserves a draft',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.fill('消えない下書き');
 await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,'height',{configurable:true,value:window.innerHeight-250});viewport.dispatchEvent(new Event('resize'));});
 await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, -250)');
 await page.locator('header').click({position:{x:370,y:22}});await expect(input).not.toBeFocused();await expect(input).toHaveValue('消えない下書き');await expect(page.locator('.composer')).toHaveCSS('height','50px');
 await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,'height',{configurable:true,value:window.innerHeight});viewport.dispatchEvent(new Event('resize'));});
 await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, 0)');
});

test('a search result older than the latest 100 entries in a day still opens within a bounded journal',async({page})=>{
 await page.goto('/');await navigate(page,'設定');
 const records=Array.from({length:201},(_,i)=>({id:crypto.randomUUID(),at:new Date(Date.UTC(2026,9,19,0,i)).toISOString(),rating:3,ratingExplicit:false,note:i?'同日の投稿 '+i:'古い記録の目印',tags:[]}));
 await page.locator('input[type=file]').setInputFiles({name:'synthetic-busy-day.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await navigate(page,'検索');await page.getByRole('searchbox').fill('古い記録の目印');await page.getByRole('button',{name:/の記録を開く/}).click();
 await expect(page.locator('.chat .journal-entry')).toHaveCount(100);await expect(page.locator('.chat .bubble').filter({hasText:'古い記録の目印'})).toBeInViewport();
});

for(const width of [320,390])test(`composer motion, aligned time and underlined tags at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),box=page.locator('.composer');
 await expect(box).toHaveCSS('height','50px');await input.fill('一行の記録');await expect(box).toHaveCSS('height','108px');
 await page.locator('header').click({position:{x:width-20,y:22}});await expect(box).toHaveCSS('height','50px');await expect(input).toHaveValue('一行の記録');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).click();await page.getByRole('button',{name:'完了',exact:true}).click();await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').first();await expect(entry.locator('.bubble')).toHaveCSS('border-radius','22px');await expect(entry.locator('.bubble')).toHaveCSS('padding','6px 7.5px');await expect(entry.locator('.tag-label')).toHaveCSS('text-decoration-line','underline');
 await page.getByRole('button',{name:/体調を選択：/}).click();await page.getByRole('slider',{name:'体調',exact:true}).fill('5');await expect(page.locator('.mood-gauge')).toHaveAttribute('data-value','5');
 const gauge=await page.locator('.mood-gauge').evaluate(el=>({width:el.getBoundingClientRect().width,angle:Number(el.getAttribute('data-angle')),arc:Number(el.querySelector('.gauge-fill')!.getAttribute('stroke-dasharray')!.split(' ')[0])}));expect(gauge.width).toBe(24);expect(gauge.arc+135).toBe(gauge.angle);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.entry-rating-bar')).toHaveCount(1);await expect(page.locator('.dial-popover')).toHaveCount(0);await expect(page.locator('.mood-gauge')).toHaveAttribute('data-value','3');
 const centers=await page.locator('.entry-main').evaluateAll(es=>es.map(e=>{const a=e.querySelector('time')!.getBoundingClientRect(),b=e.querySelector('.bubble,.entry-rating-bar')!.getBoundingClientRect();return Math.abs(a.y+a.height/2-b.y-b.height/2);}));expect(centers.every(v=>v<.1)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/mobile-record-${width}.png`});
 await navigate(page,'設定');await expect(page.locator('.tag-manager')).toHaveCount(0);await navigate(page,'タグ');await expect(page.locator('.tag-manager')).toBeVisible();await navigate(page,'検索');await page.getByRole('searchbox').focus();await expect(page.locator('.all-tag-groups')).toHaveAttribute('open','');
});
