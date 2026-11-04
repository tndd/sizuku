import {chooseRating} from './rating-helpers';
import {test,expect} from '@playwright/test';
test.use({hasTouch:true});

async function navigate(page:import('@playwright/test').Page,label:string){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();await expect(page.locator('.sidebar-layer')).toHaveCount(0);}

test('twenty tags wrap independently of a short bubble and show group color dots',async({page})=>{
 await page.goto('/');await navigate(page,'設定');
 const tags=Array.from({length:20},(_,i)=>`確認タグ${i+1}`),catalog={revision:0,groups:['生活','未分類'],groupStyles:{生活:{color:'teal',icon:'coffee'}},tags:tags.map((name,i)=>({name,group:i%2?'未分類':'生活',archived:false,quantified:false,unit:''}))};
 const records=[{id:'00000000-0000-4000-8000-000000000001',at:'2026-10-19T10:00:00+09:00',rating:5,ratingExplicit:true,note:'短い本文',tags,quantities:{[tags[0]]:2.5}},
 {id:'00000000-0000-4000-8000-000000000002',at:'2026-10-19T10:05:00+09:00',rating:3,ratingExplicit:false,note:'',tags},
 {id:'00000000-0000-4000-8000-000000000003',at:'2026-10-20T10:10:00+09:00',rating:2,ratingExplicit:true,note:'',tags:[]}];
 await page.locator('input[type=file]').setInputFiles({name:'synthetic-layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags,catalog}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();await navigate(page,'記録');
 await expect(page.locator('.day-heading')).toHaveCount(2);const rules=await page.locator('.day-heading').first().evaluate(el=>['::before','::after'].map(p=>getComputedStyle(el,p).borderTopWidth));expect(rules).toEqual(['0px','0px']);
 const headingLeft=await page.locator('.day-heading').first().evaluate(el=>el.getBoundingClientRect().left);const tagsLeft=await page.locator('.journal-entry .entry-tags').first().evaluate(el=>el.getBoundingClientRect().left);expect(Math.abs(headingLeft-tagsLeft)).toBeLessThanOrEqual(1);
 const first=page.locator('.journal-entry',{hasText:'短い本文'});await expect(first.locator('.entry-tags button')).toHaveCount(20);await expect(first.locator('.entry-tags svg')).toHaveCount(0);await expect(first.locator('.entry-tags .tag-group-dot')).toHaveCount(20);
 const tagStyles=await page.locator('.journal-entry .entry-tags').evaluateAll(es=>es.slice(0,2).map(e=>{const b=getComputedStyle(e.querySelector('button')!),i=getComputedStyle(e.querySelector('.tag-group-dot')!),l=getComputedStyle(e.querySelector('.tag-label')!);return [b.fontSize,b.color,i.width,i.opacity,l.textDecorationColor];}));expect(tagStyles[0]).toEqual(tagStyles[1]);
 const bounds=await first.evaluate(el=>({bubble:el.querySelector('.bubble')!.getBoundingClientRect().width,tags:el.querySelector('.entry-tags')!.getBoundingClientRect().width}));expect(bounds.tags).toBeGreaterThan(bounds.bubble*2);
 await expect(first.locator('.tag-mark').first()).toContainText('×2.5');
 for(const dark of [false,true]){if(dark){await navigate(page,'設定');await page.getByRole('button',{name:'ダーク',exact:true}).click();await navigate(page,'記録');}await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:`test-results/mobile-many-tags-${dark?'dark':'light'}.png`,fullPage:true});}
 await page.setViewportSize({width:320,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/mobile-many-tags-320.png',fullPage:true});
});

test('search suggests tags, combines a tag with text and opens the original day',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('風の気持ちよい朝');await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).click();await page.getByRole('button',{name:'閉じる',exact:true}).click();await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await input.fill('朝の読書');await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await navigate(page,'検索');const query=page.getByRole('searchbox',{name:'ことば・タグを検索'});await expect(page.locator('.frequent-tags')).toContainText('散歩');
 await query.fill('散');await expect(page.getByRole('region',{name:'タグの候補'})).toBeVisible();await page.getByRole('region',{name:'タグの候補'}).getByRole('button',{name:/散歩/}).click();await expect(page.locator('.search-result')).toHaveCount(1);
 await query.fill('朝');await expect(page.locator('.search-result')).toHaveCount(1);await expect(page.locator('.search-result')).toContainText('風の気持ちよい朝');
 await page.getByRole('button',{name:/の記録を開く/}).click();await expect(page.locator('.chat')).toContainText('風の気持ちよい朝');await page.getByRole('button',{name:'‹ 検索結果に戻る'}).click();await expect(query).toHaveValue('朝');
 await query.fill('存在しない語');await expect(page.locator('.search-empty')).toBeVisible();
 await page.screenshot({path:'test-results/search-empty.png'});
});

test('visual viewport keyboard inset animates the composer and outside tap preserves a draft',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.tap();await page.keyboard.insertText('消えない下書き');
 await page.evaluate(()=>{const viewport=window.visualViewport!;Object.defineProperty(viewport,'height',{configurable:true,value:window.innerHeight-250});viewport.dispatchEvent(new Event('resize'));});
 await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, -250)');
 // The header floats and lets taps pass through, so an outside tap is a coordinate tap on the page background.
 await page.mouse.click(370,22);await expect(input).not.toBeFocused();await expect(input).toHaveValue('消えない下書き');await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, 0)');await expect(page.locator('.composer')).toHaveCSS('height','44px');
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

for(const width of [320,390])test(`composer motion, aligned time and pill tags at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'}),box=page.locator('.composer');
 await expect(box).toHaveCSS('height','44px');await input.fill('一行の記録');await expect(box).toHaveCSS('height','96px');
 await page.mouse.click(width-20,22);await expect(box).toHaveCSS('height','44px');await expect(input).toHaveValue('一行の記録');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).click();await page.getByRole('button',{name:'閉じる',exact:true}).click();await expect(page.locator('.tag-picker-layer')).toHaveCount(0);await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').first();await expect(entry.locator('.bubble')).toHaveCSS('border-top-left-radius','16px');await expect(entry.locator('.bubble')).toHaveCSS('border-top-right-radius','16px');await expect(entry.locator('.bubble')).toHaveCSS('border-bottom-right-radius','5px');await expect(entry.locator('.bubble')).toHaveCSS('border-bottom-left-radius','16px');await expect(entry.locator('.bubble')).toHaveCSS('padding','2.35px 4px 2.35px 7px');await expect(entry.locator('.tag-label')).toHaveCSS('text-decoration-line','none');
 await page.getByRole('button',{name:/体調を選択：/}).click();await page.getByRole('slider',{name:'体調',exact:true}).fill('5');await expect(page.locator('.mood-gauge')).toHaveAttribute('data-value','5');
 const gauge=await page.locator('.mood-gauge').evaluate(el=>({width:el.getBoundingClientRect().width,angle:Number(el.getAttribute('data-angle')),arc:Number(el.querySelector('.gauge-fill')!.getAttribute('stroke-dasharray')!.split(' ')[0])}));expect(gauge.width).toBe(24);expect(gauge.arc+135).toBe(gauge.angle);
 await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.entry-rating-bar')).toHaveCount(1);await expect(page.locator('.is-send-fx')).toHaveCount(0);const barWidth=await page.locator('.entry-rating-bar').evaluate(el=>el.getBoundingClientRect().width);const columnWidth=await page.locator('.day-heading').first().evaluate(el=>el.getBoundingClientRect().width);expect(barWidth).toBeCloseTo(columnWidth*0.33,0);await expect(page.locator('.dial-popover')).toHaveCount(0);await expect(page.locator('.mood-gauge')).toHaveAttribute('data-value','3');
 // 時刻はタグ（本文）の上に独立した行として置かれ、丸の中心は列の左端から18px左でタグと揃う
 const checks=await page.locator('.journal-entry').evaluateAll(es=>es.map(e=>{const t=e.querySelector('time')!.getBoundingClientRect(),tags=e.querySelector('.entry-tags')?.getBoundingClientRect(),dot=e.querySelector('.timeline-dot')!.getBoundingClientRect(),body=e.querySelector('.bubble,.entry-rating-bar')!.getBoundingClientRect();return {timeAbove:(tags?tags.top:body.top)-t.bottom,dotOffset:Math.abs(dot.x+dot.width/2-(e.getBoundingClientRect().left-18))};}));expect(checks.every(v=>v.timeAbove>=0&&v.dotOffset<1)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/mobile-record-${width}.png`});
 await navigate(page,'設定');await expect(page.locator('.tag-manager')).toHaveCount(0);await navigate(page,'タグ');await expect(page.locator('.tag-manager')).toBeVisible();await navigate(page,'検索');await page.getByRole('searchbox').focus();await expect(page.locator('.all-tag-groups')).toHaveAttribute('open','');
});

test('tapping the collapsed input accepts typing and persists a record',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.tap({timeout:2500});await expect(input).toBeFocused();await page.keyboard.insertText('タップから入力');
 await expect(input).toHaveValue('タップから入力');await expect(page.locator('.composer')).toHaveCSS('height','96px');
 // Safari can report the composition-confirming Enter with isComposing=false and keyCode=229.
 await input.dispatchEvent('keydown',{key:'Enter',keyCode:229,isComposing:false});await expect(input).toHaveValue('タップから入力');await expect(page.locator('.journal-entry')).toHaveCount(0);
 await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).tap();await expect(page.locator('.bubble')).toContainText('タップから入力');await expect(page.locator('.journal-entry').last()).toContainText('タップから入力');
 await page.reload();await expect(page.locator('.bubble')).toContainText('タップから入力');
});

test('toolbar resize and scrolling do not lift an unfocused composer or dismiss on pointerdown',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await page.evaluate(()=>{Object.defineProperty(visualViewport!,'height',{configurable:true,value:innerHeight-80});visualViewport!.dispatchEvent(new Event('resize'));visualViewport!.dispatchEvent(new Event('scroll'));});
 await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, 0)');
 await input.tap();await page.keyboard.insertText('スクロール中の下書き');
 await page.locator('header').dispatchEvent('pointerdown',{pointerType:'touch'});await expect(input).toBeFocused();
 await expect(page.locator('.composer-wrap')).toHaveCSS('transform','matrix(1, 0, 0, 1, -195, 0)');
 await page.touchscreen.tap(370,22);await expect(input).not.toBeFocused();await expect(input).toHaveValue('スクロール中の下書き');
});

test('tap reveals editing and closing preserves both record and new draft',async({page})=>{
 await page.goto('/');const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.tap();await page.keyboard.insertText('編集前の本文');await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).tap();
 const entry=page.locator('.journal-entry'),time=await entry.locator('time').getAttribute('datetime'),id=await entry.getAttribute('data-record-id');
 await input.tap();await page.keyboard.insertText('新規投稿の下書き');
 const bubble=entry.locator('.bubble');await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','0');await openEntryEditor(entry);
 const dialog=page.getByRole('dialog',{name:'記録を編集'});await expect(dialog).toBeVisible();await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('タップから編集した本文');await dialog.getByRole('button',{name:/体調を選択：/}).tap();await dialog.getByRole('group',{name:'体調の選択'}).getByRole('button',{name:'最高',exact:true}).tap();await dialog.locator('.editor-tags>summary').click();await dialog.getByRole('button',{name:'散歩',exact:true}).click();await dialog.getByLabel('散歩の数量・強度').fill('3');
 await page.screenshot({path:'test-results/mobile-edit-sheet.png'});await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();await expect(dialog).toHaveCount(0);await expect(bubble).toContainText('タップから編集した本文');await expect(entry.locator('.entry-tags')).toContainText('×3');await expect(input).toHaveValue('新規投稿の下書き');await expect(entry).toHaveAttribute('data-record-id',id!);await expect(entry.locator('time')).toHaveAttribute('datetime',time!);
 await openEntryEditor(entry);await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('キャンセルする本文');await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();await expect(bubble).toContainText('タップから編集した本文');
 await page.reload();await expect(page.locator('.bubble')).toContainText('タップから編集した本文');
 await openEntryEditor(entry);await dialog.getByRole('button',{name:/体調を選択：/}).tap();await dialog.getByRole('group',{name:'体調の選択'}).getByRole('button',{name:'ふつう',exact:true}).tap();await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();await expect(entry.locator('.bubble')).toHaveCSS('background-color','rgb(220, 220, 220)');await openEntryEditor(entry);await dialog.getByRole('textbox',{name:'編集するひとこと'}).fill('');await dialog.getByRole('button',{name:/体調を選択：/}).tap();await dialog.getByRole('group',{name:'体調の選択'}).getByRole('button',{name:'ふつう',exact:true}).tap();await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();await expect(entry.locator('.entry-rating-bar')).toBeVisible();await expect(entry.locator('.entry-tags')).toContainText('散歩');await openEntryEditor(entry);await expect(dialog).toBeVisible();
});

test('selected dark tags have no nested backgrounds and retain removal and draft',async({page})=>{
 await page.goto('/');await navigate(page,'設定');await page.getByRole('button',{name:'ダーク',exact:true}).click();await navigate(page,'記録');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});await input.tap();await page.keyboard.insertText('下書きとタグ');await page.getByRole('button',{name:'タグを選択',exact:true}).tap();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).tap();await page.getByRole('button',{name:'閉じる',exact:true}).tap();
 const chip=page.locator('.chosen-tags button');await expect(chip).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(chip.locator('.tag-mark')).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(chip.locator('.tag-mark')).toHaveCSS('border-radius','999px');await expect(chip.locator('.tag-label')).toHaveCSS('text-decoration-line','none');await expect(chip).not.toContainText('×');await page.screenshot({path:'test-results/mobile-selected-dark-tags.png'});await chip.tap();await expect(page.locator('.chosen-tags')).toHaveCount(0);await expect(input).toHaveValue('下書きとタグ');
});

test('centered mood slider selects immediately, has a thick track and closes outside its own frame',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:/体調を選択：/}).tap();const popover=page.locator('.dial-popover'),slider=page.getByRole('slider',{name:'体調',exact:true});
 await expect(popover.getByRole('button')).toHaveCount(1);const rect=await popover.boundingBox();expect(Math.abs(rect!.x+rect!.width/2-195)).toBeLessThan(1);await expect(page.locator('.mood-track-visual')).toHaveCSS('height','22px');await expect(page.locator('.mood-thumb')).toHaveCSS('height','22px');
 await slider.tap();await expect(page.getByRole('button',{name:'記録を送信',exact:true})).toBeEnabled();const first=await page.locator('.mood-heading strong').evaluate(el=>getComputedStyle(el).color);await slider.fill('5');await expect(page.locator('.mood-gauge')).toHaveAttribute('data-value','5');const next=await page.locator('.mood-heading strong').evaluate(el=>getComputedStyle(el).color);expect(next).not.toBe(first);await page.screenshot({path:'test-results/mobile-centered-slider.png'});
 await page.getByRole('textbox',{name:'記録するひとこと'}).tap();await expect(popover).toHaveCount(0);await page.getByRole('button',{name:/体調を選択：/}).tap();await page.touchscreen.tap(370,22);await expect(popover).toHaveCount(0);
});

async function openEntryEditor(entry:import('@playwright/test').Locator){
 await entry.locator('.bubble,.entry-rating-bar').tap();
 await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','1');
 await entry.locator('.entry-edit').tap();
}
