import {test,expect,type Page} from '@playwright/test';
async function assertTheme(page:Page,dark:boolean){
 await expect(page.locator('html')).toHaveAttribute('data-theme',dark?'dark':'light');
 await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
 const metaColor=(await page.locator('meta[name="theme-color"]').getAttribute('content'))!;
 expect(metaColor).toMatch(/^#[0-9a-f]{6}$/i);
 const n=parseInt(metaColor.slice(1),16);
 const expectedRgb=`rgb(${(n>>16)&255}, ${(n>>8)&255}, ${n&255})`;
 expect(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme)).toBe(dark?'dark':'light');
 expect(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe(expectedRgb);
}
for(const [saved,os] of [['dark','light'],['light','dark']] as const){
 test(`manual ${saved} overrides OS ${os} on startup and restart`,async({page})=>{
  await page.emulateMedia({colorScheme:os});
  await page.addInitScript(theme=>localStorage.setItem('sizuku-theme',theme),saved);
  await page.goto('/');await assertTheme(page,saved==='dark');
  for(let restart=0;restart<2;restart++){
   await page.reload();
   await page.getByRole('button',{name:'メニューを開く'}).click();
   await page.getByRole('button',{name:'設定',exact:true}).click();
   await expect(page.getByRole('group',{name:'明暗のテーマ'}).getByRole('button',{name:saved==='dark'?'ダーク':'ライト',exact:true})).toHaveAttribute('aria-pressed','true');
   await assertTheme(page,saved==='dark');
  }
 });
}
test('settings and OS changes keep page and chrome metadata in sync',async({page})=>{
 await page.emulateMedia({colorScheme:'light'});await page.goto('/');await assertTheme(page,false);
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('button',{name:'設定',exact:true}).click();
 const themes=page.getByRole('group',{name:'明暗のテーマ'});
 await themes.getByRole('button',{name:'ダーク',exact:true}).click();await assertTheme(page,true);
 // No init-script seeding: verify a real selection survives reload.
 await page.reload();
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('button',{name:'設定',exact:true}).click();
 await expect(themes.getByRole('button',{name:'ダーク',exact:true})).toHaveAttribute('aria-pressed','true');
 await assertTheme(page,true);
 await page.emulateMedia({colorScheme:'dark'});
 await themes.getByRole('button',{name:'ライト',exact:true}).click();await assertTheme(page,false);
 await themes.getByRole('button',{name:'端末に合わせる'}).click();await assertTheme(page,true);
 await page.emulateMedia({colorScheme:'light'});await assertTheme(page,false);
});
