import {test,expect} from '@playwright/test';

test('吹き出しのある記録も体調だけの記録も、本文とタグの隙間が同じ12pxになる',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const input=page.getByRole('textbox',{name:'記録するひとこと'});
 const send=page.getByRole('button',{name:'記録を送信',exact:true});
 const chooseWalk=async()=>{
  await input.fill('散歩');
  const add=page.getByRole('button',{name:'散歩を追加',exact:true});
  await expect(add).toBeVisible();await add.click();
  await expect(page.locator('.composer-wrap>.chosen-tags .tag-mark').first()).toBeVisible();
 };
 // 本文なし（体調バー）＋タグ
 await chooseWalk();await input.fill('');await send.click();
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await expect(page.locator('.journal-entry').last().locator('.entry-rating-bar')).toBeVisible();
 // 本文あり（吹き出し）＋タグ
 await chooseWalk();await input.fill('吹き出しのある記録');await send.click();
 await expect(page.locator('.journal-entry')).toHaveCount(2);
 await expect(page.locator('.journal-entry').last().locator('.bubble')).toContainText('吹き出しのある記録');
 // 隙間の物差しは静止した状態のもの。両方の記録とも送信時エフェクト
 // （登場のポップ）が収まってから測る
 await expect(page.locator('.is-send-fx')).toHaveCount(0);
 const gaps=await page.evaluate(()=>{
  // 並びはタグが上・本文が下（2026-10-28）。隙間はタグの下端から本文の上端で測る
  const gap=(entry:Element)=>{
   const body=entry.querySelector('.bubble,.entry-rating-bar')!.getBoundingClientRect();
   const tags=entry.querySelector('.entry-tags')!.getBoundingClientRect();
   return body.top-tags.bottom;
  };
  const entries=[...document.querySelectorAll('.journal-entry')];
  // 表示は古い順: 先頭が体調だけの記録、次が吹き出しの記録
  return {bar:gap(entries[0]),bubble:gap(entries[1])};
 });
 expect(gaps.bar).toBeCloseTo(12,0);
 expect(gaps.bubble).toBeCloseTo(12,0);
 expect(Math.abs(gaps.bubble-gaps.bar)).toBeLessThanOrEqual(1);
 await page.screenshot({path:'test-results/bubble-tag-gap.png'});
});
