import {test,expect} from '@playwright/test';

async function navigate(page:import('@playwright/test').Page,label:string){
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
 await expect(page.locator('.sidebar-layer')).toHaveCount(0);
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
 const lines=page.locator('.journal-timeline-overlay [data-connection=solid] .timeline-connection');
 await expect(lines).toHaveCount(4);
 await expect(page.locator('[data-connection=dotted]')).toHaveCount(1);
 const measurements=await page.locator('.chat').evaluate(root=>{
  const svg=root.querySelector<SVGSVGElement>('svg.journal-timeline-overlay')!;
  const lines=[...svg.querySelectorAll('[data-connection=solid] .timeline-connection')],gradients=[...svg.querySelectorAll('linearGradient')];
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
 await expect.poll(()=>page.locator('.chat').evaluate(root=>{
  const chat=root.getBoundingClientRect(),overlay=root.querySelector('.journal-timeline-overlay')!.getBoundingClientRect();
  return {left:chat.left,right:document.documentElement.clientWidth-chat.right,width:chat.width,overlayWidth:overlay.width,overlayLeft:overlay.left-chat.left,inputRight:document.querySelector('.composer')!.getBoundingClientRect().right,chatRight:chat.right};
 })).toMatchObject({left:22,right:16,overlayLeft:0});
 const edge=await page.locator('.chat').evaluate(root=>{const r=root.getBoundingClientRect(),overlay=root.querySelector('.journal-timeline-overlay')!.getBoundingClientRect();return {width:r.width,overlayWidth:overlay.width,chatRight:r.right,inputRight:document.querySelector('.composer')!.getBoundingClientRect().right,available:document.documentElement.clientWidth-38};});
 expect(edge.width).toBe(edge.available);expect(edge.overlayWidth).toBe(edge.width);expect(edge.chatRight).toBe(edge.inputRight);
 await expect(lines).toHaveCount(4);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/timeline-320.png'});
});


test('initial records, remount, rail/plus alignment, date layering and smaller tags stay consistent',async({page})=>{
 await page.goto('/');await navigate(page,'設定');
 const records=[
  ['2026-10-19T01:00:00+09:00','同日内の長い間隔'],
  ['2026-10-19T22:00:00+09:00','長い本文を折り返す確認です。'.repeat(18)],
  ['2026-10-20T00:30:00+09:00','日付をまたぐ接続'],
  ['2026-10-21T10:00:00+09:00','日付をまたぐ未接続'],
 ].map(([at,note],i)=>({id:`00000000-0000-4000-8000-${String(100+i).padStart(12,'0')}`,at,note,rating:3,ratingExplicit:true,tags:['とても長いタグの名前で折り返しを確認する','散歩']}));
 await page.locator('input[type=file]').setInputFiles({name:'timeline-gaps.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();await navigate(page,'記録');
 for(const width of [320,390,599,600,760,1100]){
  await page.setViewportSize({width,height:844});
  await expect(page.locator('[data-connection=solid]')).toHaveCount(1);
  await expect(page.locator('[data-connection=dotted]')).toHaveCount(1);
  await expect.poll(()=>page.evaluate(()=>{
   const dot=document.querySelector('.timeline-dot')!.getBoundingClientRect(),plus=document.querySelector('.composer-actions>.plus')!.getBoundingClientRect();
   return Math.abs(dot.x+dot.width/2-plus.x-plus.width/2);
  })).toBeLessThan(1);
  const layout=await page.locator('.chat').evaluate(root=>{
   const svg=root.querySelector('.journal-timeline-overlay')!, heading=root.querySelectorAll('.day-heading')[1];
   const bubble=root.querySelectorAll('.bubble')[1].getBoundingClientRect(),time=root.querySelectorAll('.entry-time')[1].getBoundingClientRect();
   return {z:Number(getComputedStyle(svg).zIndex),headingZ:getComputedStyle(heading).zIndex,backing:root.querySelector('.timeline-backing')!.getAttribute('stroke'),bubbleLeft:bubble.left,timeRight:time.right,
    tagSize:getComputedStyle(root.querySelector('.entry-tags>button')!).fontSize,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  expect(layout.z).toBe(2);expect(layout.headingZ).toBe('auto');expect(layout.backing).toBe('var(--bg)');
  expect(layout.bubbleLeft).toBeGreaterThan(layout.timeRight+4);expect(layout.tagSize).toBe('12px');expect(layout.overflow).toBe(false);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.screenshot({path:`test-results/timeline-gaps-${width}.png`,fullPage:true});
 }
 // Remount with existing records catches a child layout effect reading an unattached parent ref.
 await navigate(page,'カレンダー');await navigate(page,'記録');
 await expect(page.locator('[data-connection=solid]')).toHaveCount(1);await expect(page.locator('[data-connection=dotted]')).toHaveCount(1);
 await page.reload();await expect(page.locator('[data-connection=solid]')).toHaveCount(1);await expect(page.locator('[data-connection=dotted]')).toHaveCount(1);
});
