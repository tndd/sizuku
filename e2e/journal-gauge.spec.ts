import {test,expect} from '@playwright/test';

for(const colorScheme of ['light','dark'] as const)test(`ring-and-rod gauge preserves five ratings and keyboard interaction in ${colorScheme}`,async({page})=>{
 await page.emulateMedia({colorScheme,reducedMotion:'reduce'});await page.goto('/');
 const button=page.getByRole('button',{name:/体調を選択：/}),gauge=page.locator('.mood-gauge');
 await expect(button).toBeEnabled();await button.click();
 const slider=page.getByRole('slider',{name:'体調',exact:true});const colors=[];
 for(let rating=1;rating<=5;rating++){
  await slider.fill(String(rating));await expect(gauge).toHaveAttribute('data-value',String(rating));
  await expect(gauge.locator('.gauge-needle')).toHaveAttribute('fill','none');
  await expect(gauge.locator('.gauge-needle path')).toHaveAttribute('stroke-linecap','round');
  await expect(gauge.locator('.gauge-needle circle')).toHaveAttribute('r','3.6');
  await expect(gauge).toHaveAttribute('data-angle',String(135+(rating-1)/4*270));
  colors.push(await gauge.locator('.gauge-fill').getAttribute('stroke'));
 }
 expect(new Set(colors).size).toBe(5);
 await slider.focus();await page.keyboard.press('Home');await expect(gauge).toHaveAttribute('data-value','1');
 await page.keyboard.press('ArrowRight');await expect(gauge).toHaveAttribute('data-value','2');
 await page.keyboard.press('Escape');await expect(page.locator('.dial-popover')).toHaveCount(0);await expect(button).toBeFocused();
 await page.keyboard.press('Enter');await expect(slider).toBeVisible();
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);await expect(gauge).toHaveAttribute('data-value','3');
 await expect(page.locator('.dial-popover')).toHaveCount(0);
});
