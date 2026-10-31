import {test,expect} from '@playwright/test';

// 送信時エフェクト（モック sizuku-35 の C＋A風＋B の複合、2026-10-31）:
// 線が伸び、届いた点が灯って波紋が出て、吹き出しはポップと評価色の
// 鼓動で登場する。発火は send() の一か所なので、本体送信とパネル
// 送信の両経路で出ること、線の無いケースでは波紋だけになること、
// prefers-reduced-motion では出ないこと、そして終了後の線の端点が
// ドット中心と一致したまま（確定描画を歪めていない）ことを固定する。
async function navigate(page:import('@playwright/test').Page,label:string){
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
 await expect(page.locator('.sidebar-layer')).toHaveCount(0);
}
async function seed(page:import('@playwright/test').Page,records:unknown[]){
 await page.goto('/');await navigate(page,'設定');
 await page.locator('input[type=file]').setInputFiles({name:'seed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'sizuku-v1',records,tags:[]}))});
 await expect(page.getByText('重複を除いて追加しました。',{exact:true})).toBeVisible();
 await navigate(page,'記録');
}
const record=(id:string,at:string,rating:number,note:string)=>({id,at,rating,ratingExplicit:true,note,tags:[]});
const minutesAgo=(n:number)=>new Date(Date.now()-n*60000).toISOString();

test('本体送信で線が伸びるオーバーレイと波紋が出て、終了後の端点はドット中心と一致する',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await seed(page,[record('00000000-0000-4000-8000-0000000000a1',minutesAgo(10),5,'10分前の記録')]);
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('エフェクトの確認');
 await page.getByRole('button',{name:'記録を送信'}).click();
 const last=page.locator('.journal-entry').last();
 await expect(last).toHaveClass(/is-send-fx/);
 await expect(last).toHaveClass(/fx-line/);
 await expect(page.locator('.journal-timeline-overlay .timeline-fx')).toHaveCount(1);
 await expect(last.locator('.send-ripple')).toHaveCount(2);
 // エフェクトが終わればオーバーレイと波紋は消え、線だけが残る。
 await expect(page.locator('.journal-timeline-overlay .timeline-fx')).toHaveCount(0,{timeout:5000});
 await expect(page.locator('.send-ripple')).toHaveCount(0,{timeout:5000});
 const geometry=await page.locator('.chat').evaluate(root=>{
  const box=root.getBoundingClientRect();
  const dots=[...root.querySelectorAll<HTMLElement>('.timeline-dot')].map(d=>{const r=d.getBoundingClientRect();return {x:r.left+r.width/2-box.left,y:r.top+r.height/2-box.top};});
  const line=root.querySelector('.journal-timeline-overlay [data-connection=solid] .timeline-connection')!;
  return {dots,line:{x1:Number(line.getAttribute('x1')),y1:Number(line.getAttribute('y1')),x2:Number(line.getAttribute('x2')),y2:Number(line.getAttribute('y2'))}};
 });
 expect(Math.abs(geometry.line.y1-geometry.dots[0].y)).toBeLessThan(0.6);
 expect(Math.abs(geometry.line.y2-geometry.dots[1].y)).toBeLessThan(0.6);
 expect(Math.abs(geometry.line.x1-geometry.dots[0].x)).toBeLessThan(0.6);
});

test('線の無いケースではオーバーレイは出ず、点の波紋だけが出る',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await seed(page,[record('00000000-0000-4000-8000-0000000000b1',minutesAgo(26*60),2,'昨日の記録')]);
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('線なしの送信');
 await page.getByRole('button',{name:'記録を送信'}).click();
 const last=page.locator('.journal-entry').last();
 await expect(last).toHaveClass(/fx-noline/);
 await expect(last.locator('.send-ripple')).toHaveCount(2);
 await page.waitForTimeout(700);
 await expect(page.locator('.journal-timeline-overlay .timeline-fx')).toHaveCount(0);
});

test('タグパネルの送信でも同じエフェクトが出る',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await seed(page,[record('00000000-0000-4000-8000-0000000000c1',minutesAgo(10),4,'10分前の記録')]);
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択'});
 await dialog.locator('.tag-picker-note').getByRole('textbox',{name:'記録するひとこと',exact:true}).fill('パネルから送信');
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(page.locator('.journal-entry').last()).toHaveClass(/is-send-fx/);
 await expect(page.locator('.journal-timeline-overlay .timeline-fx')).toHaveCount(1);
});

test('prefers-reduced-motion ではエフェクトは出ず、記録だけが追加される',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 await seed(page,[record('00000000-0000-4000-8000-0000000000d1',minutesAgo(10),4,'10分前の記録')]);
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('静かに送る');
 await page.getByRole('button',{name:'記録を送信'}).click();
 await expect(page.locator('.journal-entry')).toHaveCount(2);
 await page.waitForTimeout(600);
 await expect(page.locator('.is-send-fx')).toHaveCount(0);
 await expect(page.locator('.journal-timeline-overlay .timeline-fx')).toHaveCount(0);
 await expect(page.locator('.send-ripple')).toHaveCount(0);
});
