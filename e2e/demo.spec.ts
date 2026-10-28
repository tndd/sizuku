import {chooseRating} from './rating-helpers';
import {test,expect,type Page} from '@playwright/test';
test.use({timezoneId:'Asia/Tokyo'});
async function navigate(page:Page,name:string){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();}
async function stored(page:Page){return page.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('sizuku-local-v1',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result;const read=db.transaction('journal','readonly').objectStore('journal').get('main');read.onsuccess=()=>{resolve(read.result??null);db.close();};read.onerror=()=>reject(read.error);};}));}
test('730-day demo remains bounded, navigable, and never writes the empty production archive',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-10-18T12:00:00+09:00'));
 await page.goto('/');await expect(page.getByRole('button',{name:'デモを見てみる'})).toBeVisible();await expect(page.locator('.demo-banner')).toHaveCount(0);
 const before=await stored(page);expect(before).toBeNull();
 const began=Date.now();await page.getByRole('button',{name:'デモを見てみる'}).click();await expect(page.locator('.journal-entry')).toHaveCount(100);const demoMs=Date.now()-began;
 await expect(page.locator('.demo-banner')).toContainText('730日間・2037件');
 await page.getByRole('button',{name:/以前の記録を100件表示/}).click();await expect(page.locator('.journal-entry')).toHaveCount(200);
 const navBegan=Date.now();await page.getByRole('button',{name:'メニューを開く'}).click();await expect(page.locator('.sidebar-day')).toHaveCount(662);const sidebarMs=Date.now()-navBegan;
 await expect(page.locator('.sidebar-day').first()).toHaveAttribute('aria-label',/^2026-10-18 /);
 await page.locator('.sidebar-month').last().locator('summary').last().click();await page.locator('.sidebar-day').last().click();await expect(page.locator('.day-heading .day-num')).toHaveText('19日');await expect(page.locator('.year-band')).toHaveText('2024年');await expect(page.locator('.month-band')).toHaveText('10月');await expect(page.locator('.day-heading .day-weekday')).toHaveText('土曜日');expect(await page.locator('.journal-entry').count()).toBeLessThanOrEqual(5);
 await navigate(page,'カレンダー');await expect(page.locator('.distribution-chart .daily-column')).toHaveCount(14);await expect(page.locator('.distribution-chart .chart-count').last()).toHaveText('2');
 await page.getByRole('combobox',{name:'カレンダーのタグを選択'}).selectOption('散歩');await page.getByRole('combobox',{name:'グラフに追加するタグ'}).selectOption('散歩');await page.getByRole('button',{name:'グラフを追加',exact:true}).click();await expect(page.getByRole('button',{name:/^(記録回数|数量合計)$/})).toHaveCount(0);await expect(page.locator('.tag-chart-card').getByRole('combobox')).toHaveCount(0);await expect(page.locator('.tag-charts-period')).toHaveCount(1);await expect(page.locator('.tag-charts-period')).toHaveText('2026-10-05 – 2026-10-18 · 数量合計');await page.locator('.tag-counts .daily-column').last().click();await expect(page.locator('.tag-chart-value')).toContainText('2026-10-18: 1');await expect(page.locator('.tag-chart-value')).not.toContainText('km');
 await navigate(page,'統計');await expect(page.getByRole('region',{name:'記録の概要'})).toBeVisible();await expect(page.locator('[data-descriptive-tag]')).toHaveCount(14);await page.locator('.advanced-statistics>summary').click();await expect(page.locator('.advanced-statistics .association-row')).toHaveCount(14);await expect(page.locator('[data-tag=服薬]')).toHaveAttribute('data-status','not_estimable');await expect(page.locator('[data-tag=旅行]')).toHaveAttribute('data-status','not_estimable');await expect(page.getByText(/行動・薬の効果や因果関係/)).toBeVisible();await page.getByLabel('表示順',{exact:true}).selectOption('days');await expect(page.locator('.advanced-statistics .association-row').first()).toHaveAttribute('data-tag','睡眠');await page.getByLabel('表示順',{exact:true}).selectOption('estimate');await expect(page.locator('.advanced-statistics .association-row')).toHaveCount(14);await page.screenshot({path:'test-results/realistic-statistics.png',fullPage:true});
 await navigate(page,'設定');const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:/自分の記録を書き出す/}).click();const download=await downloadPromise;const stream=await download.createReadStream();let content='';for await(const chunk of stream!)content+=chunk.toString();expect(JSON.parse(content).records).toEqual([]);
 expect(await stored(page)).toEqual(before);await page.locator('.demo-banner').getByRole('button',{name:'自分の記録へ',exact:true}).click();await navigate(page,'記録');await expect(page.getByRole('button',{name:'デモを見てみる'})).toBeVisible();await page.reload();await expect(page.locator('.demo-banner')).toHaveCount(0);expect(await stored(page)).toEqual(before);expect(errors).toEqual([]);
 // Local smoke budget, not a claim about low-end devices or production latency.
 expect(demoMs).toBeLessThan(5000);expect(sidebarMs).toBeLessThan(5000);await info.attach('demo-render-timing',{body:JSON.stringify({demoMs,sidebarMs,viewport:'390x844',initialRendered:100,total:2037}),contentType:'application/json'});
});
test('switching demo preserves an existing real record through reload',async({page})=>{
 await page.goto('/');await page.getByRole('textbox',{name:'記録するひとこと'}).fill('QA real local note');await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toContainText('QA real local note');const before=await stored(page);
 await navigate(page,'設定');await page.getByRole('button',{name:/架空データでデモを見る/}).click();await expect(page.locator('.demo-banner')).toBeVisible();expect(await stored(page)).toEqual(before);await page.locator('.demo-banner').getByRole('button',{name:'自分の記録へ',exact:true}).click();await navigate(page,'記録');await page.reload();await expect(page.locator('.journal-entry')).toHaveCount(1);await expect(page.locator('.journal-entry')).toContainText('QA real local note');expect(await stored(page)).toEqual(before);
});

test('demo rolls over local midnight on visibility refresh without touching real data',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-10-31T23:59:00+09:00'));
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await navigate(page,'カレンダー');await expect(page.getByRole('heading',{name:'2026年 10月'})).toBeVisible();
 await expect(page.locator('.calendar-day.today')).toHaveAttribute('aria-label','2026-10-31 2件');
 await page.clock.setFixedTime(new Date('2026-11-01T00:00:01+09:00'));await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await expect(page.getByRole('heading',{name:'2026年 11月'})).toBeVisible();await expect(page.locator('.calendar-day.today')).toHaveAttribute('aria-label','2026-11-01 2件');
 await page.getByRole('button',{name:'メニューを開く'}).click();await expect(page.locator('.sidebar-day').first()).toHaveAttribute('aria-label',/^2026-11-01 /);await expect(page.locator('.sidebar-day')).toHaveCount(662);expect(await stored(page)).toBeNull();
});
