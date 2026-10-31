import {test,expect} from '@playwright/test';
for(const width of [320,390,1280])test(`journal uses right edge and search tag buttons are pills (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('散歩');await page.getByRole('button',{name:'散歩を追加',exact:true}).click();
 const composerMark=page.locator('.composer-wrap>.chosen-tags .tag-mark').first();
 const pillStyle=await composerMark.evaluate(e=>{const s=getComputedStyle(e);return {border:s.borderTopColor,background:s.backgroundColor,radius:s.borderRadius,padding:s.padding};});
 const note='長文と改行の確認\n'+'LongUnbrokenText'.repeat(50);await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();await expect(entry.locator('.bubble')).toContainText(note);
 // このスペックが固定するのは静止した幾何。送信時エフェクトの登場
 // （ポップの transform、約1.1秒）が収まってから測る
 await expect(page.locator('.is-send-fx')).toHaveCount(0);
 const geometry=await entry.evaluate(root=>{const r=(selector:string)=>{const x=root.querySelector(selector)!.getBoundingClientRect();return {left:x.left,right:x.right,width:x.width,height:x.height};};return {bubble:r('.bubble'),edit:r('.entry-edit'),time:r('time'),dot:r('.timeline-dot'),content:r('.entry-content'),columnRight:document.querySelector('.day-heading')!.getBoundingClientRect().right,overflow:document.documentElement.scrollWidth>innerWidth};});
 expect(geometry.bubble.right).toBeCloseTo(geometry.columnRight,1);
 // 吹き出しは右寄せで、幅は内容列の84%が上限（2026-10-28の物差し、モック実測）
 expect(geometry.edit.width).toBe(44);expect(geometry.edit.height).toBe(44);expect(geometry.bubble.width).toBeCloseTo(geometry.content.width*0.84,1);expect(geometry.bubble.height).toBeGreaterThan(44);expect(geometry.overflow).toBe(false);
 await expect(entry.locator('.entry-tags .tag-label')).toHaveCSS('text-decoration-line','none');await expect(entry.locator('.entry-tags .tag-mark')).toHaveCSS('border-radius','999px');await expect(entry.locator('.entry-tags .tag-mark')).toHaveCSS('border-top-width','1px');await expect(entry.locator('.entry-tags .tag-mark')).toHaveCSS('background-color','rgb(255, 255, 255)');
 await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'検索',exact:true}).click();
 const browser=page.locator('.search-screen .tag-browser');await expect(browser.getByRole('heading',{name:/タグから探す/})).toBeVisible();
 await browser.locator('summary').click();
 const buttons=browser.locator('.tag-options button');expect(await buttons.count()).toBeGreaterThan(0);
 for(const button of await buttons.all()){await expect(button).toHaveCSS('border-radius','999px');await expect(button).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(button.locator('.tag-mark')).toHaveCSS('border-radius','999px');}
 const searchMark=browser.locator('.tag-mark').filter({hasText:'散歩'}).first();
 expect(await searchMark.evaluate(e=>{const s=getComputedStyle(e);return {border:s.borderTopColor,background:s.backgroundColor,radius:s.borderRadius,padding:s.padding};})).toEqual(pillStyle);
 await browser.getByRole('button',{name:'散歩',exact:true}).first().click();await expect(page.locator('.search-filter')).toContainText('散歩');await expect(page.locator('.search-result')).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});
