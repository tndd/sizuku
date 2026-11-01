import {test,expect} from '@playwright/test';

for(const width of [320,390,599,600,1280])test(`吹き出しの右端と幅（内容列の84%）を維持 (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('折り返しを確認する長い合成記録。'.repeat(12));
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 // 幾何の期待値は静止した状態から引く。送信時エフェクト（登場の
 // ポップの transform）が収まってから測る
 await expect(page.locator('.is-send-fx')).toHaveCount(0);
 await page.keyboard.press('Escape');
 const measure=()=>page.evaluate(()=>{
  const rect=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect();
  const app=rect('.app'),chat=rect('.chat'),dot=rect('.timeline-dot'),plus=rect('.composer-actions>.plus'),time=rect('.entry-time'),edit=rect('.entry-edit'),bubble=rect('.bubble'),content=rect('.entry-content'),composer=rect('.composer-wrap'),inputBox=rect('.composer');
  const range=document.createRange();range.selectNodeContents(document.querySelector('.entry-time')!);
  const hh=document.querySelector('.entry-time .time-hh')!,mm=document.querySelector('.entry-time .time-mm')!;
  return {rail:dot.x+dot.width/2-app.x,right:app.right-chat.right,plus:plus.x+plus.width/2-app.x,left:chat.left-app.left,timeLeft:time.left-app.left,timeRight:range.getBoundingClientRect().right,timeBottom:time.bottom,bubbleTop:bubble.top,hhFont:getComputedStyle(hh).fontSize,mmFont:getComputedStyle(mm).fontSize,editLeft:edit.left,editWidth:edit.width,editHeight:edit.height,editRight:edit.right,bubbleLeft:bubble.left,bubbleRight:bubble.right,bubbleWidth:bubble.width,contentWidth:content.width,chatRight:chat.right,inputRight:inputBox.right,composerWidth:composer.width,appWidth:app.width,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 const geometry=await measure();
 // 線の中心は画面左から35px（600px以上では58px）。日カードの幾何
 // （モック sizuku-29 版A）: 内容列は chat 左端＋31px、ドットは列の
 // 18px左が中心。右端の余白は19px
 expect(geometry.rail).toBe(width<600?35:58);
 expect(geometry.right).toBe(19);
 // 吹き出しは右寄せで、幅は内容列の84%が上限（2026-10-28の物差し、モック実測）。時刻行には重ならない
 // （案Cで時刻が大きくなり幅も広がった。時刻は独立した行で吹き出しはその下の行にあるため、
 //   重なりの判定は横方向ではなく、吹き出しの上端が時刻行の下端より下にあることで見る）
 expect(geometry.bubbleWidth).toBeCloseTo(geometry.contentWidth*0.84,1);
 expect(geometry.bubbleTop).toBeGreaterThanOrEqual(geometry.timeBottom);
 // 時刻は案Cの形（時だけ大きく・分は小さく）のまま、寸法は1つの比例系
 // （モック sizuku-33 B段: 時=u・分=0.65u、u=clamp(20px, 4.87vw, 26px)。
 // 411px では従来どおり 20/13px）。期待値は各幅で規制式から引く
 const u=Math.min(26,Math.max(20,4.87*width/100));
 expect(parseFloat(geometry.hhFont)).toBeCloseTo(u,1);expect(parseFloat(geometry.mmFont)).toBeCloseTo(u*0.65,1);
 expect(geometry.left).toBe(width<600?22:45);
 // 時刻は内容列の左端（見出し・タグと同列）から始まる
 expect(geometry.timeLeft).toBe(width<600?53:76);
 expect(geometry.editWidth).toBe(44);expect(geometry.editHeight).toBe(44);

 // 吹き出しの右端はカード右縁の内側16.5px（600px以上では中身の
 // 右端を寄せて内側を揃えるため39.5px）。chat の右端からは
 // 16.5 −（19 − 14）= 11.5px 内側（600px以上では 39.5 − 5 = 34.5px）
 expect(geometry.bubbleRight).toBeCloseTo(geometry.chatRight-(width<600?11.5:34.5),1);
 expect(geometry.composerWidth).toBe(geometry.appWidth);
 expect(geometry.overflow).toBe(false);
 await page.screenshot({path:`test-results/journal-margin-${width}.png`});
 // The rating-only shape shares the same right edge and retains its intentional width.
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const rating=page.locator('.journal-entry').last();await expect(rating.locator('.entry-rating-bar')).toBeVisible();
 expect(await rating.locator('.entry-rating-bar').evaluate(el=>el.getBoundingClientRect().right)).toBeCloseTo(geometry.chatRight-(width<600?11.5:34.5),1);
});
