import {test,expect} from '@playwright/test';

for(const width of [320,390,599,600,1280])test(`吹き出しの右端と幅（内容列の8割）を維持 (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('折り返しを確認する長い合成記録。'.repeat(12));
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await page.keyboard.press('Escape');
 const measure=()=>page.evaluate(()=>{
  const rect=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect();
  const app=rect('.app'),chat=rect('.chat'),dot=rect('.timeline-dot'),plus=rect('.composer-actions>.plus'),time=rect('.entry-time'),edit=rect('.entry-edit'),bubble=rect('.bubble'),content=rect('.entry-content'),composer=rect('.composer-wrap'),inputBox=rect('.composer');
  return {rail:dot.x+dot.width/2-app.x,right:app.right-chat.right,plus:plus.x+plus.width/2-app.x,left:chat.left-app.left,timeLeft:time.left-app.left,timeRight:time.right,editLeft:edit.left,editWidth:edit.width,editHeight:edit.height,editRight:edit.right,bubbleLeft:bubble.left,bubbleRight:bubble.right,bubbleWidth:bubble.width,contentWidth:content.width,chatRight:chat.right,inputRight:inputBox.right,composerWidth:composer.width,appWidth:app.width,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 const geometry=await measure();
 expect(geometry.rail).toBe(width<600?41:70);
 expect(geometry.chatRight).toBe(geometry.inputRight);
 // 吹き出しは右寄せで、幅は内容列の8割が上限（2026-10-28の物差し）。時刻には重ならない
 expect(geometry.bubbleWidth).toBeCloseTo(geometry.contentWidth*0.8,1);
 expect(geometry.bubbleLeft).toBeGreaterThan(geometry.timeRight);
 expect(geometry.left).toBe(width<600?22:45);
 expect(geometry.plus).toBe(geometry.rail);
 expect(geometry.timeLeft).toBe(geometry.rail+12.5);
 expect(geometry.editWidth).toBe(44);expect(geometry.editHeight).toBe(44);

 expect(geometry.bubbleRight).toBe(geometry.chatRight);
 expect(geometry.composerWidth).toBe(geometry.appWidth);
 expect(geometry.overflow).toBe(false);
 await page.screenshot({path:`test-results/journal-margin-${width}.png`});
 // The rating-only shape shares the same right edge and retains its intentional width.
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const rating=page.locator('.journal-entry').last();await expect(rating.locator('.entry-rating-bar')).toBeVisible();
 expect(await rating.locator('.entry-rating-bar').evaluate(el=>el.getBoundingClientRect().right)).toBe(geometry.chatRight);
});
