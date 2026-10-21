import {test,expect,type Page} from '@playwright/test';
import {chooseRating} from './rating-helpers';
test.use({hasTouch:true});
async function navigate(page:Page,name:string){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();await expect(page.locator('.sidebar-layer')).toHaveCount(0);}
test('tag rename carries chart preferences through reload and chart swipe stays local',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).first().click();await page.getByRole('button',{name:'完了',exact:true}).click();await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await navigate(page,'カレンダー');await page.getByRole('combobox',{name:'グラフに追加するタグ'}).selectOption('散歩');await page.getByRole('button',{name:'グラフを追加',exact:true}).click();await page.getByRole('button',{name:'記録回数',exact:true}).click();
 const scroller=page.locator('.tag-chart-scroll');expect(await scroller.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
 await scroller.evaluate(el=>{for(const [i,x]of [48,85,130].entries()){const touch=new Touch({identifier:1,target:el,clientX:x,clientY:120});el.dispatchEvent(new TouchEvent(i===0?'touchstart':i===2?'touchend':'touchmove',{bubbles:true,touches:i===2?[]:[touch],changedTouches:[touch]}));}});
 await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
 await navigate(page,'タグ');await page.locator('.tag-manager').getByRole('button',{name:'散歩',exact:true}).click();await page.getByRole('textbox',{name:'タグ名',exact:true}).fill('朝の散歩');await page.getByRole('button',{name:'タグを保存',exact:true}).click();await expect(page.locator('.tag-edit')).toHaveCount(0);
 await navigate(page,'カレンダー');await expect(page.getByRole('article',{name:'朝の散歩のグラフ'})).toBeVisible();await expect(page.getByRole('button',{name:'記録回数',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.reload();await navigate(page,'カレンダー');await expect(page.getByRole('article',{name:'朝の散歩のグラフ'})).toBeVisible();await expect(page.getByRole('article',{name:'散歩のグラフ',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'記録回数',exact:true})).toHaveAttribute('aria-pressed','true');
 await navigate(page,'統計');await expect(page.getByRole('region',{name:'記録の概要'})).toContainText('1件・1記録日');await expect(page.locator('[data-descriptive-tag="朝の散歩"]')).toBeVisible();
});
