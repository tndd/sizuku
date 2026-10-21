import {test,expect} from '@playwright/test';

async function navigate(page:import('@playwright/test').Page,label:string){
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
}

test('6時間以内の記録は3.5pxで接続し、色の遷移を中央に寄せても画面からはみ出さない',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await navigate(page,'設定');
 const rows=[
  ['2026-10-19T22:00:00+09:00',5,'夜の記録'],
  ['2026-10-19T23:30:00+09:00',2,'1時間半後'],
  ['2026-10-20T00:30:00+09:00',4,'日付をまたぐ'],
  ['2026-10-20T06:00:00+09:00',1,'5時間半後'],
  ['2026-10-20T12:00:00+09:00',3,'6時間ちょうど'],
  ['2026-10-20T18:00:01+09:00',5,'6時間を1秒超過'],
 ] as const;
 const records=rows.map(([at,rating,note],i)=>({id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,at,rating,ratingExplicit:true,note,tags:[]}));
 await page.locator('input[type=file]').setInputFiles({name:'timeline.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await navigate(page,'記録');await expect(page.locator('.journal-entry')).toHaveCount(6);
 const lines=page.locator('.journal-timeline-overlay line');
 await expect(lines).toHaveCount(4);
 const measurements=await page.locator('.chat').evaluate(root=>{
  const svg=root.querySelector<SVGSVGElement>('svg.journal-timeline-overlay')!;
  const lines=[...svg.querySelectorAll('line')],gradients=[...svg.querySelectorAll('linearGradient')];
  const box=root.getBoundingClientRect();
  return {
   width:svg.getBoundingClientRect().width,rootWidth:root.clientWidth,
   dots:[...root.querySelectorAll<HTMLElement>('.timeline-dot')].map(d=>({y:d.getBoundingClientRect().top+d.getBoundingClientRect().height/2-box.top,color:getComputedStyle(d).backgroundColor})),
   lines:lines.map((l,i)=>({width:l.getAttribute('stroke-width'),y1:Number(l.getAttribute('y1')),y2:Number(l.getAttribute('y2')),units:gradients[i].getAttribute('gradientUnits'),stops:[...gradients[i].querySelectorAll('stop')].map(s=>({at:s.getAttribute('offset'),color:getComputedStyle(s).stopColor}))})),
   bubbles:[...root.querySelectorAll('.journal-entry .bubble p')].map(n=>n.textContent)
  };
 });
 expect(measurements.width).toBeCloseTo(measurements.rootWidth,0);
 expect(measurements.bubbles).toEqual(rows.map(x=>x[2]));
 expect(measurements.lines.map(x=>x.width)).toEqual(['3.5','3.5','3.5','3.5']);
 for(let i=0;i<4;i++){
  const line=measurements.lines[i];
  expect(line.units).toBe('userSpaceOnUse');
  expect(line.y1).toBeCloseTo(measurements.dots[i].y,0);
  expect(line.y2).toBeCloseTo(measurements.dots[i+1].y,0);
  expect(line.stops.map(x=>x.at)).toEqual(['0%','38%','62%','100%']);
  expect(line.stops[0].color).toBe(measurements.dots[i].color);
  expect(line.stops[3].color).toBe(measurements.dots[i+1].color);
 }
 await page.screenshot({path:'test-results/timeline-390.png'});
 await page.setViewportSize({width:320,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await expect.poll(async()=>page.locator('.journal-timeline-overlay').evaluate(el=>Math.round(el.getBoundingClientRect().width))).toBe(276);
 await expect(lines).toHaveCount(4);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/timeline-320.png'});
});
