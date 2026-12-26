import {test,expect} from '@playwright/test';

for(const theme of ['light','dark'] as const){
 test(`B popup palette, entrance, keyboard and stable layout (${theme})`,async({page},testInfo)=>{
  await page.emulateMedia({colorScheme:theme,reducedMotion:'no-preference'});
  await page.goto('/');
  const input=page.getByRole('textbox',{name:'記録するひとこと'}),trigger=page.getByRole('button',{name:'体調を選択：ふつう'});
  await expect(input).toBeVisible();
  const before=await input.boundingBox();
  await trigger.click();
  const popup=page.getByRole('group',{name:'体調の選択'}),slider=popup.getByRole('slider',{name:'体調',exact:true});
  const animation=await popup.evaluate(el=>{
   const a=el.getAnimations()[0] as CSSAnimation;a.pause();a.currentTime=0;
   const style=getComputedStyle(el),timing=a.effect!.getTiming(),frames=(a.effect as KeyframeEffect).getKeyframes();
   return {name:a.animationName,duration:timing.duration,easing:style.animationTimingFunction,opacity:style.opacity,matrix:style.transform,frames};
  });
  expect(animation.name).toBe('mood-popover-enter');expect(animation.duration).toBe(180);expect(animation.easing).toBe('cubic-bezier(0.22, 1, 0.36, 1)');expect(animation.opacity).toBe('0');
  expect(animation.matrix).toMatch(/, 6\)$/);expect(animation.frames[0].transform).toBe('translate(-50%, 6px)');
  await popup.evaluate(el=>{const a=el.getAnimations()[0];a.currentTime=90;});
  const mid=await popup.evaluate(el=>({opacity:Number(getComputedStyle(el).opacity),y:new DOMMatrix(getComputedStyle(el).transform).m42}));
  expect(mid.opacity).toBeGreaterThan(0);expect(mid.opacity).toBeLessThan(1);expect(mid.y).toBeGreaterThanOrEqual(0);expect(mid.y).toBeLessThan(6);
  await popup.evaluate(el=>{const a=el.getAnimations()[0];a.finish();});
  await expect(popup).toHaveCSS('opacity','1');expect(await input.boundingBox()).toEqual(before);
  await expect(slider).toHaveValue('3');await expect(slider).toHaveAttribute('step','1');
  const seenThumbColors:string[]=[];
  const neutralThumb=await popup.locator('.mood-thumb').evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(neutralThumb).toBeTruthy();
  await page.screenshot({path:testInfo.outputPath(`slider-${theme}.png`)});
  const gradient=await popup.locator('.mood-track-visual').evaluate(el=>getComputedStyle(el).backgroundImage);
  expect(gradient).toContain('gradient');
  await slider.focus();await slider.press('Home');await expect(slider).toHaveValue('1');await expect(slider).toHaveAttribute('aria-valuetext','最悪');
  const firstColor=await popup.locator('.mood-thumb').evaluate(el=>getComputedStyle(el).backgroundColor);
  seenThumbColors.push(firstColor);
  let prevColor=firstColor;
  for(let value=2;value<=5;value++){
   await slider.press('ArrowRight');await expect(slider).toHaveValue(String(value));
   await expect.poll(()=>popup.locator('.mood-thumb').evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe(prevColor);
   prevColor=await popup.locator('.mood-thumb').evaluate(el=>getComputedStyle(el).backgroundColor);
   seenThumbColors.push(prevColor);
  }
  expect(new Set(seenThumbColors).size).toBe(5);
  await slider.press('Escape');await expect(popup).toHaveCount(0);await expect(page.getByRole('button',{name:'体調を選択：最高'})).toBeFocused();
  await page.getByRole('button',{name:'体調を選択：最高'}).click();await expect(popup).toBeVisible();
  await popup.getByRole('button',{name:'体調の選択を閉じる'}).click();await expect(popup).toHaveCount(0);
  await page.getByRole('button',{name:'体調を選択：最高'}).click();await expect(popup).toBeVisible();// The header floats and lets taps pass through, so an outside tap is a coordinate tap on the page background.
  await page.mouse.click(195,22);await expect(popup).toHaveCount(0);
  expect(await input.boundingBox()).toEqual(before);
 });
}

test('reduced motion opens instantly without displacement on each opening',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 for(let i=0;i<2;i++){
  await page.getByRole('button',{name:'体調を選択：ふつう'}).click();
  const popup=page.getByRole('group',{name:'体調の選択'});
  await expect(popup).toHaveCSS('animation-name','none');await expect(popup).toHaveCSS('opacity','1');
  expect(await popup.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m42)).toBe(0);
  expect(await popup.evaluate(el=>el.getAnimations().length)).toBe(0);
  await popup.getByRole('button',{name:'体調の選択を閉じる'}).click();
 }
});

for(const width of [320,390,1280]){
 test(`popup stays centered and only popup rises at ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:844});await page.goto('/');
  const trigger=page.getByRole('button',{name:'体調を選択：ふつう'}),input=page.getByRole('textbox',{name:'記録するひとこと'});
  const triggerBefore=await trigger.boundingBox(),inputBefore=await input.boundingBox();
  await trigger.click();const popup=page.getByRole('group',{name:'体調の選択'});
  await popup.evaluate(el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=0;});
  expect(await trigger.boundingBox()).toEqual(triggerBefore);expect(await input.boundingBox()).toEqual(inputBefore);
  const start=await popup.boundingBox();
  await popup.evaluate(el=>el.getAnimations()[0].finish());
  const end=await popup.boundingBox();expect(start!.y-end!.y).toBeCloseTo(6);expect(start!.x).toBeCloseTo(end!.x);
  expect(end!.x+end!.width/2).toBeCloseTo(width/2);expect(end!.x).toBeGreaterThanOrEqual(0);expect(end!.x+end!.width).toBeLessThanOrEqual(width);
  expect(await trigger.boundingBox()).toEqual(triggerBefore);expect(await input.boundingBox()).toEqual(inputBefore);
  await page.screenshot({path:testInfo.outputPath(`slider-${width}.png`)});
 });
}
