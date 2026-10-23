import {test,expect} from '@playwright/test';
import {chooseRating} from './rating-helpers';
// 散歩's deterministic accent (lib/tags.ts tagAccentColor): #c29200.
const ACCENT='rgb(194, 146, 0)';
test('journal tag display switches between pill and underline from the header menu and persists',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('表示モードの確認');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).click();
 await page.getByRole('button',{name:'完了',exact:true}).click();
 await chooseRating(page);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const mark=page.locator('.journal-entry .entry-tags .tag-mark').first();
 const label=mark.locator('.tag-label');
 await expect(mark).toBeVisible();
 // Default is the pill display, with a tail dot in the tag's accent color.
 await expect(mark).toHaveCSS('border-radius','999px');
 await expect(mark).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(label).toHaveCSS('text-decoration-line','none');
 const dot=await mark.evaluate(el=>{const s=getComputedStyle(el,'::after');return {content:s.content,width:s.width,backgroundColor:s.backgroundColor};});
 expect(dot.content).not.toBe('none');expect(dot.width).toBe('6px');expect(dot.backgroundColor).toBe(ACCENT);
 // The ⋮ menu lives at the top right of the journal screen only.
 const trigger=page.getByRole('button',{name:'表示設定',exact:true});
 await expect(trigger).toBeVisible();
 await trigger.click();
 const menu=page.getByRole('menu',{name:'記録の表示設定'});
 await expect(menu).toBeVisible();
 await expect(menu.getByRole('menuitemradio',{name:'ピル型'})).toHaveAttribute('aria-checked','true');
 await expect(menu.getByRole('menuitemradio',{name:'アンダーライン型'})).toHaveAttribute('aria-checked','false');
 await menu.getByRole('menuitemradio',{name:'アンダーライン型'}).click();
 await expect(menu).toHaveCount(0);
 // Underline display: no pill chrome, underline painted with the same accent color, no dot.
 await expect(mark).toHaveCSS('border-radius','0px');
 await expect(label).toHaveCSS('text-decoration-line','underline');
 await expect(label).toHaveCSS('text-decoration-color',ACCENT);
 const noDot=await mark.evaluate(el=>getComputedStyle(el,'::after').content);
 expect(noDot).toBe('none');
 expect(await page.evaluate(()=>localStorage.getItem('sizuku-tag-style'))).toBe('underline');
 expect(await page.evaluate(()=>document.documentElement.dataset.tagStyle)).toBe('underline');
 // The choice survives a reload.
 await page.reload();
 await expect(page.locator('.journal-entry .entry-tags .tag-mark').first()).toHaveCSS('border-radius','0px');
 await expect(page.locator('.journal-entry .entry-tags .tag-label').first()).toHaveCSS('text-decoration-color',ACCENT);
 // Switch back to pills; the same tag keeps the same accent color.
 await page.getByRole('button',{name:'表示設定',exact:true}).click();
 await page.getByRole('menuitemradio',{name:'アンダーライン型'}).waitFor();
 await expect(page.getByRole('menuitemradio',{name:'アンダーライン型'})).toHaveAttribute('aria-checked','true');
 await page.getByRole('menuitemradio',{name:'ピル型'}).click();
 await expect(page.locator('.journal-entry .entry-tags .tag-mark').first()).toHaveCSS('border-radius','999px');
 await page.reload();
 await expect(page.locator('.journal-entry .entry-tags .tag-mark').first()).toHaveCSS('border-radius','999px');
 // The ⋮ trigger is not shown on other screens.
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'カレンダー',exact:true}).click();
 await expect(page.getByRole('button',{name:'表示設定',exact:true})).toHaveCount(0);
});
