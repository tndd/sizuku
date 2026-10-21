import {test,expect} from '@playwright/test';

for (const viewport of [{width:390,height:500},{width:320,height:480}]) {
 test('設定ボタンは常に表示され、記録一覧だけがスクロールする '+viewport.width+'px',async({page})=>{
  await page.setViewportSize(viewport);
  await page.goto('/');
  await page.getByRole('button',{name:'デモを見てみる',exact:true}).click();
  await page.getByRole('button',{name:'メニューを開く'}).click();
  const sidebar=page.locator('.sidebar');
  await sidebar.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  const records=sidebar.locator('.sidebar-records');
  const nav=sidebar.locator('.sidebar-nav-links');
  const button=sidebar.getByRole('button',{name:'設定',exact:true});
  await expect(button).toBeInViewport();
  await expect(records).toHaveCSS('overflow-y','auto');
  await expect(sidebar).toHaveCSS('overflow-y','hidden');
  const startButton=await button.boundingBox();
  const startNav=await nav.boundingBox();
  const initialScroll=await records.evaluate(el=>el.scrollTop);
  const scrollMetrics=await records.evaluate(el=>({height:el.clientHeight,total:el.scrollHeight}));
  expect(scrollMetrics.total).toBeGreaterThan(scrollMetrics.height+100);
  await page.screenshot({path:'test-results/sidebar-fixed-settings-'+viewport.width+'-top.png'});
  await records.evaluate(el=>el.scrollTop=el.scrollHeight);
  await expect.poll(async()=>records.evaluate(el=>el.scrollTop)).toBeGreaterThan(initialScroll+100);
  const endButton=await button.boundingBox();
  const endNav=await nav.boundingBox();
  expect(Math.abs(endButton!.y-startButton!.y)).toBeLessThan(1);
  expect(Math.abs(endNav!.y-startNav!.y)).toBeLessThan(1);
  await expect(button).toBeInViewport();
  await page.screenshot({path:'test-results/sidebar-fixed-settings-'+viewport.width+'-bottom.png'});
  await button.click();
  await expect(page.getByRole('heading',{name:'あなたのしずく'})).toBeVisible();
 });
}
