import {test,expect} from '@playwright/test';

for(const width of [320,390,599,600,1280])test(`吹き出しの右端と幅（内容列の84%）を維持 (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('折り返しを確認する長い合成記録。'.repeat(12));
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await page.keyboard.press('Escape');
 const measure=()=>page.evaluate(()=>{
  const rect=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect();
  const app=rect('.app'),chat=rect('.chat'),dot=rect('.timeline-dot'),plus=rect('.composer-actions>.plus'),time=rect('.entry-time'),edit=rect('.entry-edit'),bubble=rect('.bubble'),content=rect('.entry-content'),composer=rect('.composer-wrap'),inputBox=rect('.composer');
  const range=document.createRange();range.selectNodeContents(document.querySelector('.entry-time')!);
  const hh=document.querySelector('.entry-time .time-hh')!,mm=document.querySelector('.entry-time .time-mm')!;
  return {rail:dot.x+dot.width/2-app.x,right:app.right-chat.right,plus:plus.x+plus.width/2-app.x,left:chat.left-app.left,timeLeft:time.left-app.left,timeRight:range.getBoundingClientRect().right,timeBottom:time.bottom,bubbleTop:bubble.top,hhFont:getComputedStyle(hh).fontSize,mmFont:getComputedStyle(mm).fontSize,editLeft:edit.left,editWidth:edit.width,editHeight:edit.height,editRight:edit.right,bubbleLeft:bubble.left,bubbleRight:bubble.right,bubbleWidth:bubble.width,contentWidth:content.width,chatRight:chat.right,inputRight:inputBox.right,composerWidth:composer.width,appWidth:app.width,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 const geometry=await measure();
 // 線の中心は画面左から27px（600px以上では50px）、右端の余白は19px
 expect(geometry.rail).toBe(width<600?27:50);
 expect(geometry.right).toBe(19);
 // 吹き出しは右寄せで、幅は内容列の84%が上限（2026-10-28の物差し、モック実測）。時刻行には重ならない
 // （案Cで時刻が大きくなり幅も広がった。時刻は独立した行で吹き出しはその下の行にあるため、
 //   重なりの判定は横方向ではなく、吹き出しの上端が時刻行の下端より下にあることで見る）
 expect(geometry.bubbleWidth).toBeCloseTo(geometry.contentWidth*0.84,1);
 expect(geometry.bubbleTop).toBeGreaterThanOrEqual(geometry.timeBottom);
 // 時刻は案Cの書体（時だけ20px・分は13px、モック sizuku-10）
 expect(geometry.hhFont).toBe('20px');expect(geometry.mmFont).toBe('13px');
 expect(geometry.left).toBe(width<600?22:45);
 // 時刻は内容列の左端（見出し・タグと同列）から始まる
 expect(geometry.timeLeft).toBe(width<600?45:68);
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
