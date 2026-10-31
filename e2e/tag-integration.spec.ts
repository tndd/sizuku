import {test,expect,type Page} from '@playwright/test';
import {chooseRating} from './rating-helpers';
test.use({hasTouch:true});
async function navigate(page:Page,name:string){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name,exact:true}).click();await expect(page.locator('.sidebar-layer')).toHaveCount(0);}
test('tag rename preserves quantity charts through reload and compact chart touches stay local',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).first().click();await page.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('3');await page.getByRole('button',{name:'閉じる',exact:true}).click();await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await navigate(page,'カレンダー');await page.getByRole('combobox',{name:'グラフに追加するタグ'}).selectOption('散歩');await page.getByRole('button',{name:'グラフを追加',exact:true}).click();await expect(page.locator('.tag-counts .chart-count').last()).toHaveText('3');await expect(page.getByRole('button',{name:/^(記録回数|数量合計)$/})).toHaveCount(0);await expect(page.locator('.tag-chart-card').getByRole('combobox')).toHaveCount(0);await expect(page.locator('.tag-charts-period')).toHaveCount(1);await expect(page.locator('.tag-charts-period')).toContainText('数量合計');
 const scroller=page.locator('.tag-chart-scroll');expect(await scroller.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 // Compact charts do not scroll horizontally, so the chart interaction that
 // must stay local is a tap on a day column: it selects the day inside the
 // chart instead of triggering page-level navigation.
 await scroller.locator('.daily-column').last().tap();await expect(page.locator('.tag-chart-value')).toBeVisible();
 await expect(page.getByRole('button',{name:'メニューを開く'})).toHaveAttribute('aria-expanded','false');
 await navigate(page,'タグ');await page.locator('.tag-manager').getByRole('button',{name:'散歩',exact:true}).click();await page.getByRole('textbox',{name:'タグ名',exact:true}).fill('朝の散歩');await page.getByRole('button',{name:'タグを保存',exact:true}).click();await expect(page.locator('.tag-edit')).toHaveCount(0);
 await navigate(page,'カレンダー');await expect(page.getByRole('article',{name:'朝の散歩のグラフ'})).toBeVisible();await expect(page.getByRole('article',{name:'朝の散歩のグラフ'}).locator('.chart-count').last()).toHaveText('3');await expect(page.getByRole('button',{name:/^(記録回数|数量合計)$/})).toHaveCount(0);await expect(page.locator('.tag-chart-card').getByRole('combobox')).toHaveCount(0);
 await page.reload();await navigate(page,'カレンダー');await expect(page.getByRole('article',{name:'朝の散歩のグラフ'})).toBeVisible();await expect(page.getByRole('article',{name:'散歩のグラフ',exact:true})).toHaveCount(0);await expect(page.getByRole('article',{name:'朝の散歩のグラフ'}).locator('.chart-count').last()).toHaveText('3');await expect(page.getByRole('button',{name:/^(記録回数|数量合計)$/})).toHaveCount(0);await expect(page.locator('.tag-chart-card').getByRole('combobox')).toHaveCount(0);
 await navigate(page,'統計');await expect(page.getByRole('region',{name:'記録の概要'})).toContainText('1件');await expect(page.getByRole('region',{name:'記録の概要'})).toContainText('記録日数');await expect(page.locator('[data-descriptive-tag="朝の散歩"]')).toBeVisible();
});
