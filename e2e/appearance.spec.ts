import {test,expect,type Page} from '@playwright/test';
test.use({timezoneId:'Asia/Tokyo'});
async function navigate(page:Page,name:string){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();}
async function seed(page:Page){
 await page.clock.setFixedTime(new Date('2026-10-20T12:00:00+09:00'));
 await page.goto('/');await navigate(page,'設定');
 const entries:[string,number,boolean][]=[['2026-10-20',3,true],['2026-10-20',3,true],['2026-10-19',1,true],['2026-10-19',5,true],['2026-10-18',3,false],['2026-10-17',2,true],['2026-10-01',4,true],['2026-09-30',3,true],['2025-12-31',3,true]];
 const records=entries.map(([day,rating,ratingExplicit],i)=>({id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,at:day+`T${String(i+1).padStart(2,'0')}:00:00+09:00`,rating,ratingExplicit,note:`架空の記録 ${i+1}`,tags:[]}));
 await page.locator('input[type=file]').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
}
test('approved light/dark colours apply by role and theme persists from settings',async({page})=>{
 await seed(page);await page.getByRole('button',{name:'ライト',exact:true}).click();
 await expect(page.locator('header button')).toHaveCount(1);
 await navigate(page,'記録');
 const lightLowBg=await page.locator('.bubble').filter({hasText:'架空の記録 3'}).evaluate(el=>getComputedStyle(el).backgroundColor);
 const lightHighBg=await page.locator('.bubble').filter({hasText:'架空の記録 4'}).evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(lightLowBg).not.toBe(lightHighBg);
 await navigate(page,'カレンダー');
 const lightLegend=await page.locator('.legend i').first().evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(lightLegend).toBeTruthy();
 expect((await page.locator('.month-heading').boundingBox())!.y).toBeGreaterThanOrEqual((await page.locator('header').boundingBox())!.height);
 await page.screenshot({path:'test-results/appearance-calendar-light.png',fullPage:true});
 await navigate(page,'設定');await page.getByRole('button',{name:'ダーク',exact:true}).click();await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await navigate(page,'記録');
 const darkLowBg=await page.locator('.bubble').filter({hasText:'架空の記録 3'}).evaluate(el=>getComputedStyle(el).backgroundColor);
 const darkHighBg=await page.locator('.bubble').filter({hasText:'架空の記録 4'}).evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(darkLowBg).not.toBe(darkHighBg);
 expect(darkLowBg).not.toBe(lightLowBg);
 expect(darkHighBg).not.toBe(lightHighBg);
 await page.screenshot({path:'test-results/appearance-chat-dark.png'});
 await navigate(page,'カレンダー');
 const darkLegend=await page.locator('.legend i').first().evaluate(el=>getComputedStyle(el).backgroundColor);
 expect(darkLegend).not.toBe(lightLegend);
 await page.screenshot({path:'test-results/appearance-calendar-dark.png',fullPage:true});
 await navigate(page,'設定');await page.getByRole('button',{name:'端末に合わせる',exact:true}).click();await page.emulateMedia({colorScheme:'light'});await expect(page.locator('html')).toHaveAttribute('data-theme','light');await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
});
test('range graph includes legacy neutral posts and leaves genuinely empty days blank',async({page})=>{
 await seed(page);await navigate(page,'カレンダー');
 const neutral=page.getByRole('button',{name:'2026-10-20 · 評価3のみ · 2件'});await expect(neutral.locator('.range-circle')).toBeVisible();
 const box=(await neutral.locator('.range-mark').boundingBox())!;expect(box.width).toBe(11);expect(box.height).toBe(11);
 const spread=page.getByRole('button',{name:'2026-10-19 · 評価1〜5 · 2件'});expect((await spread.locator('.range-mark').boundingBox())!.height).toBe(91);
 await expect(page.getByRole('button',{name:'2026-10-18 · 評価3のみ · 1件'}).locator('.range-circle')).toBeVisible();
 await spread.click();await expect(page.locator('.range-detail')).toContainText('評価1〜5 · 2件');
 await page.setViewportSize({width:320,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/appearance-calendar-320.png',fullPage:true});
});
test('flat sidebar uses month headings and disjoint current week/month groups',async({page})=>{
 await seed(page);await page.getByRole('button',{name:'メニューを開く'}).click();
 await expect(page.locator('.sidebar-month h4')).toHaveText(['2026年10月']);
 const year=page.locator('.sidebar-month').first();await expect(year.locator('summary')).toHaveText(['今週','今月']);
 await expect(year.locator('.sidebar-period').nth(0).locator('.sidebar-day')).toHaveCount(2);
 await expect(year.locator('.sidebar-period').nth(1).locator('.sidebar-day')).toHaveCount(3);
 await expect(page.locator('.sidebar-day').first()).toContainText('20日');
 const positions=await page.locator('.sidebar-day:visible').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().left));expect(new Set(positions).size).toBe(1);
 await expect(page.locator('.sidebar-period:not([open])')).toHaveCount(0);
 await page.locator('.sidebar').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));await page.screenshot({path:'test-results/appearance-sidebar.png'});
 await page.locator('.sidebar-month').getByRole('button',{name:/2026-09-30/}).click();await expect(page.locator('.bubble')).toContainText('架空の記録 8');
});
