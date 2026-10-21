import {test,expect,type Page} from '@playwright/test';
import {chooseRating} from './rating-helpers';
async function calendar(page:Page){await page.getByRole('button',{name:'メニューを開く'}).click();await page.getByRole('navigation').getByRole('button',{name:'カレンダー',exact:true}).click();}
async function add(page:Page,tag:string){await page.getByRole('combobox',{name:'グラフに追加するタグ'}).selectOption(tag);await page.getByRole('button',{name:'グラフを追加',exact:true}).click();}
test('calendar and multiple tag cards are independent, persist and can all be removed',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 await expect(page.locator('.tag-chart-card')).toHaveCount(0);
 await page.getByRole('combobox',{name:'カレンダーのタグを選択'}).selectOption('仕事');
 await add(page,'散歩');await add(page,'睡眠');
 const walk=page.getByRole('article',{name:'散歩のグラフ'}),sleep=page.getByRole('article',{name:'睡眠のグラフ'});
 await expect(walk.getByRole('button',{name:'数量合計',exact:true})).toHaveAttribute('aria-pressed','true');
 await walk.getByRole('button',{name:'記録回数',exact:true}).click();
 await expect(sleep.getByRole('button',{name:'数量合計',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('combobox',{name:'カレンダーのタグを選択'})).toHaveValue('仕事');
 await walk.getByRole('combobox').selectOption('読書');
 await expect(sleep.getByRole('combobox')).toHaveValue('睡眠');
 await expect(page.getByRole('combobox',{name:'カレンダーのタグを選択'})).toHaveValue('仕事');
 await expect(page.getByRole('combobox',{name:'グラフに追加するタグ'}).getByRole('option',{name:'睡眠',exact:true})).toHaveCount(0);
 await expect(page.locator('.distribution-chart .daily-column')).toHaveCount(14);
 const card=page.getByRole('article',{name:'読書のグラフ'});
 const boxes=await card.locator('.daily-column').evaluateAll(columns=>columns.map(column=>{const label=column.querySelector('.chart-count')!.getBoundingClientRect(),bar=column.querySelector('.count-bar')!.getBoundingClientRect();return label.bottom<=bar.top+1;}));
 expect(boxes.every(Boolean)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.reload();await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);
 await expect(page.locator('.tag-chart-card')).toHaveCount(2);
 await expect(page.getByRole('article',{name:'読書のグラフ'}).getByRole('button',{name:'記録回数',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'読書のグラフを削除'}).click();await page.getByRole('button',{name:'睡眠のグラフを削除'}).click();await expect(page.locator('.tag-chart-card')).toHaveCount(0);
 await page.reload();await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);await expect(page.locator('.tag-chart-card')).toHaveCount(0);
});
test('unavailable preference storage warns without blocking chart controls',async({page})=>{
 await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.includes('tag-charts'))throw new DOMException('blocked','QuotaExceededError');return original.call(this,key,value);};});
 await page.goto('/');await page.getByRole('button',{name:'デモを見てみる'}).click();await calendar(page);await add(page,'散歩');
 await expect(page.getByText('グラフの表示設定を保存できません。再読み込みすると元に戻ります。')).toBeVisible();
 const card=page.getByRole('article',{name:'散歩のグラフ'});await card.getByRole('button',{name:'記録回数',exact:true}).click();await expect(card.getByRole('button',{name:'記録回数',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'散歩のグラフを削除'}).click();await expect(page.locator('.tag-chart-card')).toHaveCount(0);
});

test('fractional multi-digit totals stay readable above bars on mobile',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'タグを選択',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).first().click();await page.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('1000.5');await page.getByRole('button',{name:'完了',exact:true}).click();await chooseRating(page);await page.getByRole('button',{name:'記録を送信',exact:true}).click();await expect(page.locator('.journal-entry')).toHaveCount(1);
 await calendar(page);await add(page,'散歩');const label=page.locator('.tag-counts .chart-count').last();await expect(label).toHaveText('1,000.5');
 expect(await label.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
