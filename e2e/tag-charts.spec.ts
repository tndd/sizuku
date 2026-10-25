import {test,expect,type Page} from '@playwright/test';
import {chooseRating} from './rating-helpers';
async function calendar(page:Page){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'カレンダー',exact:true}).click();}
async function edit(page:Page,tag:string){await page.getByRole('button',{name:`${tag}のグラフを編集`,exact:true}).click();}
async function add(page:Page,tag:string){await page.getByRole('combobox',{name:'グラフに追加するタグ'}).selectOption(tag);await page.getByRole('button',{name:'グラフを追加',exact:true}).click();}
for(const width of [320,390,1280])test(`calendar and multiple tag cards are independent, persist and can all be removed (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 await expect(page.locator('.tag-chart-card')).toHaveCount(0);
 await page.getByRole('combobox',{name:'カレンダーのタグを選択'}).selectOption('仕事');
 await add(page,'散歩');await add(page,'睡眠');
 await expect(page.locator('.tag-charts-help')).toHaveCount(0);await expect(page.getByText('グラフの説明')).toHaveCount(0);
 const walk=page.getByRole('article',{name:'散歩のグラフ'}),sleep=page.getByRole('article',{name:'睡眠のグラフ'});
 await expect(page.getByRole('combobox',{name:'カレンダーのタグを選択'})).toHaveValue('仕事');
 await expect(walk.locator('.metric-options')).toHaveCount(0);await expect(page.locator('.tag-charts-period')).toContainText('数量合計');await expect(page.locator('.tag-charts-period')).toHaveCount(1);await expect(walk.locator('.footnote,.tag-chart-period')).toHaveCount(0);
 await expect(walk.getByRole('combobox')).toHaveCount(0);await expect(sleep.getByRole('combobox')).toHaveCount(0);
 await edit(page,'散歩');await expect(walk.getByRole('button',{name:'散歩のグラフを上へ'})).toBeDisabled();
 await edit(page,'睡眠');await expect(sleep.getByRole('button',{name:'睡眠のグラフを下へ'})).toBeDisabled();
 await sleep.getByRole('button',{name:'睡眠のグラフを上へ'}).click();
 await expect(page.locator('.tag-chart-card h3')).toHaveText(['睡眠','散歩']);
 for(const action of await page.locator('.tag-chart-actions button').all()){const box=(await action.boundingBox())!;expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);}
 await expect(page.getByRole('combobox',{name:'カレンダーのタグを選択'})).toHaveValue('仕事');
 await expect(page.getByRole('combobox',{name:'グラフに追加するタグ'}).getByRole('option',{name:'睡眠',exact:true})).toHaveCount(0);
 await expect(page.locator('.distribution-chart .daily-column')).toHaveCount(14);
 const card=page.getByRole('article',{name:'散歩のグラフ'});
 const boxes=await card.locator('.daily-column').evaluateAll(columns=>columns.map(column=>{const label=column.querySelector('.chart-count');if(!label)return true;const bar=column.querySelector('.count-bar')!.getBoundingClientRect();return label.getBoundingClientRect().bottom<=bar.top+1;}));
 expect(boxes.every(Boolean)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.reload();await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 await expect(page.locator('.tag-chart-card')).toHaveCount(2);
 await expect(page.locator('.tag-chart-card h3')).toHaveText(['睡眠','散歩']);
 await edit(page,'散歩');await page.getByRole('button',{name:'散歩のグラフを削除'}).click();await edit(page,'睡眠');await page.getByRole('button',{name:'睡眠のグラフを削除'}).click();await expect(page.locator('.tag-chart-card')).toHaveCount(0);
 await page.reload();await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);await expect(page.locator('.tag-chart-card')).toHaveCount(0);
});
test('unavailable preference storage warns without blocking chart controls',async({page})=>{
 await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.includes('tag-charts'))throw new DOMException('blocked','QuotaExceededError');return original.call(this,key,value);};});
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);await add(page,'散歩');
 await expect(page.getByText('グラフの表示設定を保存できません。再読み込みすると元に戻ります。')).toBeVisible();
 await edit(page,'散歩');await page.getByRole('button',{name:'散歩のグラフを削除'}).click();await expect(page.locator('.tag-chart-card')).toHaveCount(0);
});

test('multi-digit totals stay readable above bars on mobile and display as integers',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).first().click();await page.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('1001');await page.getByRole('button',{name:'完了',exact:true}).click();await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await calendar(page);await add(page,'散歩');const label=page.locator('.tag-counts .chart-count').last();await expect(label).toHaveText('1001');await expect(label).toHaveAttribute('title','1,001');await page.locator('.tag-counts .daily-column').last().click();await expect(page.locator('.tag-chart-value')).toContainText('1,001');
 expect(await label.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('legacy count preferences reload as quantity without restoring selectors',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sizuku-demo-tag-charts',JSON.stringify([{tag:'散歩',metric:'entries'},{tag:'睡眠',metric:'quantity'}])));
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 const walk=page.getByRole('article',{name:'散歩のグラフ'});
 await expect(page.locator('.tag-charts-period')).toContainText('数量合計');await expect(page.locator('.tag-charts-period')).toHaveCount(1);await expect(walk.locator('.footnote,.tag-chart-period')).toHaveCount(0);await expect(walk.locator('.metric-options,select')).toHaveCount(0);
 await edit(page,'散歩');await walk.getByRole('button',{name:'散歩のグラフを下へ'}).click();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('sizuku-demo-tag-charts')!))).toEqual([{tag:'睡眠',metric:'quantity'},{tag:'散歩',metric:'quantity'}]);
});

for(const width of [320,390,1280])test(`compact cards fit all fourteen days and use the tag accent color (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);await add(page,'散歩');await add(page,'睡眠');
 const card=page.getByRole('article',{name:'散歩のグラフ'});await expect(card.locator('.daily-column')).toHaveCount(14);await expect(card.locator('h3')).toHaveText('散歩');
 expect(await card.locator('.tag-chart-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 const box=(await card.boundingBox())!;expect(box.height).toBeLessThanOrEqual(120);
 const first=(await card.locator('.daily-column').first().boundingBox())!,last=(await card.locator('.daily-column').last().boundingBox())!;expect(first.x).toBeGreaterThanOrEqual(box.x);expect(last.x+last.width).toBeLessThanOrEqual(box.x+box.width+1);
 await expect(card.locator('.chart-count').filter({hasText:/^0\.5$/})).toHaveCount(0);await expect(card.locator('.chart-count').filter({hasText:/^1$/})).toHaveCount(0);
 const normalRects=await card.locator('.chart-count').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}));
 for(let i=0;i<normalRects.length;i++)for(let j=i+1;j<normalRects.length;j++){const a=normalRects[i],b=normalRects[j];expect(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top).toBe(true);}
 await expect(card).toHaveCSS('--tag-chart-color','#b59c6b');await expect(card.locator('.tag-chart-color-dot')).toHaveCSS('background-color','rgb(181, 156, 107)');await expect(card.locator('.count-bar').first()).toHaveCSS('background-color','rgb(181, 156, 107)');await expect(card.locator('.count-track').first()).toHaveCSS('height','64px');
 const dotBox=(await card.locator('.tag-chart-color-dot').boundingBox())!,nameButtonBox=(await card.locator('.tag-chart-name').boundingBox())!;expect(Math.abs(dotBox.x-nameButtonBox.x)).toBeLessThanOrEqual(1);expect(Math.abs(dotBox.y+dotBox.height/2-(nameButtonBox.y+nameButtonBox.height/2))).toBeLessThanOrEqual(1);
 await edit(page,'散歩');await expect(card.locator('.tag-chart-settings input')).toHaveCount(0);await card.getByRole('button',{name:'完了',exact:true}).click();
 await page.reload();await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);await expect(card).toHaveCSS('--tag-chart-color','#b59c6b');await expect(card.locator('.tag-chart-color-dot')).toHaveCSS('background-color','rgb(181, 156, 107)');
 await edit(page,'散歩');await page.keyboard.press('Escape');await expect(card.getByRole('button',{name:'散歩のグラフを編集'})).toBeFocused();await expect(card.locator('.tag-chart-settings')).toHaveCount(0);
 await page.screenshot({path:`test-results/compact-tag-charts-${width}.png`,fullPage:true});
});

test('long chart names wrap without metadata and share one fourteen-day header',async({page})=>{
 const name='あとで読む記事の整理と日々の調べもの';
 await page.setViewportSize({width:320,height:844});await page.addInitScript(name=>localStorage.setItem('sizuku-demo-tag-charts',JSON.stringify([{tag:name,metric:'quantity'},{tag:'散歩',metric:'quantity'}])),name);
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 const card=page.getByRole('article',{name:`${name}のグラフ`});await expect(card.locator('h3')).toHaveText(name);await expect(card.locator('.tag-chart-unit,.chart-date')).toHaveCount(0);await expect(page.locator('.tag-chart-dates')).toHaveCount(1);await expect(page.locator('.tag-chart-dates .chart-date')).toHaveCount(14);
 expect(await card.locator('h3').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await card.locator('.tag-chart-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 const nameBox=(await card.locator('h3').boundingBox())!;expect(nameBox.height).toBeGreaterThan(30);await page.screenshot({path:'test-results/compact-tag-charts-long-name.png',fullPage:true});
});

test('fourteen extreme small values remain nonzero and show no numeric labels',async({page})=>{
 await page.setViewportSize({width:320,height:844});await page.goto('/');await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();
 const records=Array.from({length:14},(_,i)=>({id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,at:new Date(Date.now()-(13-i)*86400000).toISOString(),rating:3,ratingExplicit:true,note:'合成グラフ検証',tags:['散歩'],quantities:{散歩:1e-300}}));
 await page.locator('input[type=file]').setInputFiles({name:'graph-extreme.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:['散歩']}))});await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await calendar(page);await add(page,'散歩');await expect(page.locator('.tag-counts .chart-count')).toHaveCount(0);await expect(page.locator('.tag-counts .count-bar')).toHaveCount(14);
 await expect(page.locator('.tag-counts .daily-column').first()).toHaveAttribute('aria-label',/: 0$/);
 await page.screenshot({path:'test-results/compact-tag-charts-extreme.png',fullPage:true});
});
test('chart add row gives the tag select the larger share and one shared height',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 const boxes=await page.locator('.tag-chart-add').evaluate(el=>{const select=el.querySelector('select')!.getBoundingClientRect(),button=el.querySelector('button')!.getBoundingClientRect();return {selectWidth:select.width,buttonWidth:button.width,selectHeight:select.height,buttonHeight:button.height,selectTop:select.top,buttonTop:button.top};});
 expect(boxes.selectWidth).toBeGreaterThan(boxes.buttonWidth);
 expect(boxes.selectWidth/boxes.buttonWidth).toBeGreaterThanOrEqual(1.8);
 expect(boxes.selectWidth/boxes.buttonWidth).toBeLessThanOrEqual(2.2);
 expect(Math.abs(boxes.selectHeight-boxes.buttonHeight)).toBeLessThanOrEqual(1);
 expect(Math.abs(boxes.selectTop-boxes.buttonTop)).toBeLessThanOrEqual(1);
});
