import type {Page} from '@playwright/test';
export async function chooseRating(page:Page){
 if(await page.locator('.composer-wrap').getAttribute('data-rating-selected')==='true')return;
 const trigger=page.getByRole('button',{name:/体調を選択：/});
 if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click();
 await page.getByRole('slider',{name:'体調',exact:true}).press('Home');
 await page.getByRole('slider',{name:'体調',exact:true}).press('ArrowRight');
 await page.getByRole('slider',{name:'体調',exact:true}).press('ArrowRight');
 await page.getByRole('button',{name:'体調の選択を閉じる',exact:true}).click();
}
