import {test,expect} from '@playwright/test';

// 広い画面での日カードの左右マージン（2026-11-01 実機指摘、モック
// sizuku-39/40 経由の確定形）:
// 600px 以上では main の左インセットだけが 22->45px に広がり、
// カードは左端だけ 37px 位置へ後退して右寄り・23px 狭くなっていた。
// 確定形は「外側も内側も揃える」: カード面を左へ 23px 伸ばして
// 画面端->カードを全幅 14px に揃え、さらに中身の右端（吹き出し・
// 体調バー・「N件」）だけを 23px 内側へ寄せて、内側の余白も端基準で
// 左右同値にする（600px未満 16.5px / 600px以上 39.5px）。
// レール・時刻列・見出しの左位置は全幅で不変であることもここで固定する。
for(const width of [390,800,1280])test(`日カードの外側・内側マージンは全幅で左右同値・タイムライン不変 (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 await input.fill('広い画面のカード幅を確認する合成記録。');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await expect(page.locator('.is-send-fx')).toHaveCount(0);
 const geometry=await page.evaluate(()=>{
  const rect=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect();
  const app=rect('.app'),card=rect('.day-card'),dot=rect('.timeline-dot'),time=rect('.entry-time'),bubble=rect('.bubble'),count=rect('.day-count');
  return {cardToLeft:card.left-app.left,cardToRight:app.right-card.right,rail:dot.x+dot.width/2-app.x,timeLeft:time.left-app.x,dotEdgeToCardL:dot.left-card.left,bubbleToCardR:card.right-bubble.right,countToCardR:card.right-count.right,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 const inner=width<600?16.5:39.5;
 expect(geometry.cardToLeft).toBeCloseTo(14,1);
 expect(geometry.cardToRight).toBeCloseTo(14,1);
 expect(geometry.rail).toBe(width<600?35:58);
 expect(geometry.timeLeft).toBe(width<600?53:76);
 // 内側も端基準で左右同値: ドットの左端 -> カード左縁、
 // 吹き出し右端 -> カード右縁、「N件」右端 -> カード右縁
 expect(geometry.dotEdgeToCardL).toBeCloseTo(inner,1);
 expect(geometry.bubbleToCardR).toBeCloseTo(inner,1);
 expect(geometry.countToCardR).toBeCloseTo(inner,1);
 expect(geometry.overflow).toBe(false);
});
