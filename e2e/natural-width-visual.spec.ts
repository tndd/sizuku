import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const cases=[['one','あ'],['short','短文'],['medium','今日の記録です'],['long','読みやすい幅を確認するための合成記録です。'.repeat(5)],['newline','一行目の合成記録\n二行目も自然な幅'],['tag-only','']] as const;
for(const width of [320,390])for(const theme of ['light','dark'])test(`visual acceptance ${width}px ${theme}`,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'設定',exact:true}).click();await page.getByRole('button',{name:theme==='dark'?'ダーク':'ライト',exact:true}).click();await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'記録',exact:true}).click();await expect(page.locator('.sidebar-layer')).toHaveCount(0);await expect(page.locator('.scrim')).toHaveCount(0);await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
 const input=page.getByRole('textbox',{name:'記録するひとこと'});const data=[];
 for(const [name,note] of cases.filter(([name])=>!process.env.SIZUKU_VISUAL_ONE_ONLY||name==='one')){
  if(!note){await input.fill('散歩');await page.getByRole('button',{name:'散歩を追加',exact:true}).click();}
  await input.fill(note);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await page.keyboard.press('Escape');
  const entry=page.locator('.journal-entry').first(),target=entry.locator(note?'.bubble':'.entry-rating-bar'),edit=entry.getByRole('button',{name:'この記録を編集'});
  await expect(target).toBeVisible();if(note)await expect(target).toHaveText(note);else await expect(entry.locator('.entry-tags')).toContainText('散歩');await target.scrollIntoViewIfNeeded();await expect(edit).toHaveCSS('opacity','0');
  const metrics=()=>entry.evaluate(root=>{const bubble=root.querySelector('.bubble'),body=(bubble??root.querySelector('.entry-rating-bar'))!,r=body.getBoundingClientRect(),time=root.querySelector('time')!.getBoundingClientRect(),control=root.querySelector('.entry-edit')!.getBoundingClientRect();const range=document.createRange();if(bubble)range.selectNodeContents(bubble.querySelector('p')!);return{width:r.width,height:r.height,left:r.left,right:r.right,gap:r.left-time.right,contentWidth:root.querySelector('.entry-content')!.getBoundingClientRect().width,editWidth:control.width,editHeight:control.height,textWidth:bubble?range.getBoundingClientRect().width:null,lineRects:bubble?[...range.getClientRects()].map(x=>({left:x.left,right:x.right,width:x.width})):[],columnRight:document.querySelector('.day-heading')!.getBoundingClientRect().right,overflow:document.documentElement.scrollWidth>innerWidth};});
  await expect(page.locator('html')).toHaveAttribute('data-theme',theme);const before=await metrics();expect(before.right).toBeCloseTo(before.columnRight,1);expect(before.overflow).toBe(false);
  if(['one','short','medium'].includes(name))expect(before.width).toBeCloseTo(before.textWidth!+26,0);
  if(name==='long')expect(before.width).toBeCloseTo(before.contentWidth*0.82,0);if(name==='tag-only')expect(before.width).toBeCloseTo(before.contentWidth*0.33,0);
  const box=await entry.boundingBox();const clip={x:0,y:Math.max(0,box!.y-55),width,height:Math.min(844-Math.max(0,box!.y-55),box!.height+75)};
  await page.screenshot({path:test.info().outputPath(`${name}-before.png`),clip});
  await target.click({position:{x:8,y:4}});await expect(edit).toHaveCSS('opacity','1');expect(await metrics()).toEqual(before);await page.screenshot({path:test.info().outputPath(`${name}-shown.png`),clip});
  await page.keyboard.press('Escape');
  // Escape must dismiss the independent popup immediately.
  await expect(edit).toHaveCSS('opacity','0',{timeout:500});expect(await metrics()).toEqual(before);await page.screenshot({path:test.info().outputPath(`${name}-closed.png`),clip});
  data.push({name,note,metrics:before});
 }
 fs.writeFileSync(test.info().outputPath('measurements.json'),JSON.stringify(data,null,2));
});
