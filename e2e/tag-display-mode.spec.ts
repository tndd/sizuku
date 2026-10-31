import {test,expect} from '@playwright/test';
import {chooseRating} from './rating-helpers';
// 散歩's accent is the calendar tag charts' automatic color for the tag name
// (lib/tag-charts.ts tagChartColorForTag): the legacy hash color #b59c6b
// mapped to its nearest unified palette color, きいろ #e0a80c.
const ACCENT='rgb(224, 168, 12)';
// Dot display fill (unified 2026-10-27): the accent mixed toward
// white at the reader's chosen strength, default 0.6 — the accent at
// 60% mixed with 40% white, in both themes the same way.
const ACCENT_FILL=[236,203,109];
// The fill at 原色 (strength 1.0, no white mixed in) is the accent itself.
const ACCENT_RGB=[224,168,12];
// Chromium serializes a color-mix result as color(srgb r g b) with
// 0..1 channels (6 decimal places, so rescaling lands within ~0.5 of
// the true channel); compare per channel with a tolerance of 1.
function expectColor(actual:string,expected:number[]){
 const nums=(actual.match(/[\d.]+/g)??[]).map(Number);
 const rgb=actual.startsWith('color(')?nums.map(n=>n*255):nums;
 expected.forEach((v,i)=>expect(Math.abs(rgb[i]-v)).toBeLessThanOrEqual(1));
}
// 散歩 belongs to 生活, whose group color is teal; since 2026-10-27 the
// group colors resolve by name into the unified tag palette, so teal
// resolves to みどり (#2e9e77). The group dot is drawn boosted at
// drawing time (OKLCH relative color: lightness -0.03, chroma x1.8
// capped at 0.14), and Chromium serializes the result in oklch, so
// the expectation is the serialized boosted value.
const GROUP='oklch(0.596919 0.14 165.318)';
test('journal tag display switches between pill, underline and dot from the header menu and persists',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('表示モードの確認');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'散歩',exact:true}).click();
 await page.getByRole('button',{name:'閉じる',exact:true}).click();
 await chooseRating(page);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const mark=page.locator('.journal-entry .entry-tags .tag-mark').first();
 const label=mark.locator('.tag-label');
 await expect(mark).toBeVisible();
 // Default is the pill display, with the rounded tail cap painted in the tag's accent color.
 await expect(mark).toHaveCSS('border-radius','999px');
 await expect(mark).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(label).toHaveCSS('text-decoration-line','none');
 const tail=await mark.evaluate(el=>{const s=getComputedStyle(el,'::after');return {content:s.content,width:s.width,backgroundColor:s.backgroundColor};});
 expect(tail.content).not.toBe('none');expect(tail.width).toBe('12px');expect(tail.backgroundColor).toBe(ACCENT);
 // The leading marker is a plain dot in the group color (散歩 belongs to 生活 = teal, drawn boosted), never a group icon symbol.
 await expect(mark.locator('svg')).toHaveCount(0);
 const lead=await mark.locator('.tag-group-dot').evaluate(el=>{const s=getComputedStyle(el);return {width:s.width,height:s.height,backgroundColor:s.backgroundColor};});
 expect(lead.width).toBe('7px');expect(lead.height).toBe('7px');expect(lead.backgroundColor).toBe(GROUP);
 // The ⋮ menu lives at the top right of the journal screen only.
 const trigger=page.getByRole('button',{name:'表示設定',exact:true});
 await expect(trigger).toBeVisible();
 await trigger.click();
 const menu=page.getByRole('menu',{name:'記録の表示設定'});
 await expect(menu).toBeVisible();
 await expect(menu.getByRole('menuitemradio',{name:'ピル型'})).toHaveAttribute('aria-checked','true');
 await expect(menu.getByRole('menuitemradio',{name:'アンダーライン型'})).toHaveAttribute('aria-checked','false');
 await expect(menu.getByRole('menuitemradio',{name:'ドット型'})).toHaveAttribute('aria-checked','false');
 await menu.getByRole('menuitemradio',{name:'アンダーライン型'}).click();
 await expect(menu).toHaveCount(0);
 // Underline display: no pill chrome, underline painted with the same accent color, no tail cap.
 await expect(mark).toHaveCSS('border-radius','0px');
 await expect(label).toHaveCSS('text-decoration-line','underline');
 await expect(label).toHaveCSS('text-decoration-color',ACCENT);
 const noTail=await mark.evaluate(el=>getComputedStyle(el,'::after').content);
 expect(noTail).toBe('none');
 expect(await page.evaluate(()=>localStorage.getItem('sizuku-tag-style'))).toBe('underline');
 expect(await page.evaluate(()=>document.documentElement.dataset.tagStyle)).toBe('underline');
 // The choice survives a reload.
 await page.reload();
 await expect(page.locator('.journal-entry .entry-tags .tag-mark').first()).toHaveCSS('border-radius','0px');
 await expect(page.locator('.journal-entry .entry-tags .tag-label').first()).toHaveCSS('text-decoration-color',ACCENT);
 // Dot display: the pill frame stays (same border and radius as the pill
 // display) and no underline, but the whole mark is filled with the tag's
 // accent color at the default strength 0.6 (the accent at 60% mixed
 // toward white, the same derivation in both themes). The only dot is
 // the leading group dot — the same dot in the same head position as
 // the other displays — and there is no tail element. Because the dot
 // sits on the fill here, it wears a thin ring in the surface color so
 // it stays visible on similar hues. The label sits on the fill in the
 // fixed dark #272b2a in both themes.
 await trigger.click();
 const dotMenu=page.getByRole('menu',{name:'記録の表示設定'});
 await expect(dotMenu.getByRole('menuitemradio',{name:'ドット型'})).toHaveAttribute('aria-checked','false');
 await dotMenu.getByRole('menuitemradio',{name:'ドット型'}).click();
 await expect(dotMenu).toHaveCount(0);
 await expect(mark).toHaveCSS('border-radius','999px');
 await expect(mark).toHaveCSS('border-top-width','1px');
 expectColor(await mark.evaluate(el=>getComputedStyle(el).backgroundColor),ACCENT_FILL);
 await expect(label).toHaveCSS('text-decoration-line','none');
 await expect(label).toHaveCSS('color','rgb(39, 43, 42)');
 await expect(mark.locator('.tag-group-dot')).toBeVisible();
 const dot=await mark.locator('.tag-group-dot').evaluate(el=>{const s=getComputedStyle(el);return {width:s.width,height:s.height,backgroundColor:s.backgroundColor,boxShadow:s.boxShadow};});
 expect(dot.width).toBe('7px');expect(dot.height).toBe('7px');expect(dot.backgroundColor).toBe(GROUP);
 expect(dot.boxShadow).not.toBe('none');expect(dot.boxShadow).toContain('1.5px');
 // The dot is at the head of the mark, before the label.
 const dotBox=await mark.locator('.tag-group-dot').boundingBox();
 const labelBox=await label.boundingBox();
 expect(dotBox!.x).toBeLessThan(labelBox!.x);
 // No tail element in this display.
 const noDotTail=await mark.evaluate(el=>getComputedStyle(el,'::after').content);
 expect(noDotTail).toBe('none');
 expect(await page.evaluate(()=>localStorage.getItem('sizuku-tag-style'))).toBe('dot');
 expect(await page.evaluate(()=>document.documentElement.dataset.tagStyle)).toBe('dot');
 // The dot choice survives a reload.
 await page.reload();
 const markAfterReload=page.locator('.journal-entry .entry-tags .tag-mark').first();
 await expect(markAfterReload).toHaveCSS('border-radius','999px');
 expectColor(await markAfterReload.evaluate(el=>getComputedStyle(el).backgroundColor),ACCENT_FILL);
 await expect(markAfterReload.locator('.tag-label')).toHaveCSS('text-decoration-line','none');
 await expect(markAfterReload.locator('.tag-group-dot')).toBeVisible();
 const dotAfterReload=await markAfterReload.locator('.tag-group-dot').evaluate(el=>{const s=getComputedStyle(el);return {width:s.width,backgroundColor:s.backgroundColor,boxShadow:s.boxShadow};});
 expect(dotAfterReload.width).toBe('7px');expect(dotAfterReload.backgroundColor).toBe(GROUP);expect(dotAfterReload.boxShadow).toContain('1.5px');
 const noDotTailAfterReload=await markAfterReload.evaluate(el=>getComputedStyle(el,'::after').content);
 expect(noDotTailAfterReload).toBe('none');
 // The fill strength is a reader setting in the same menu: the default
 // is 0.6倍, and 原色 paints the accent itself with no white mixed in.
 // The choice is stored and survives a reload, like the display mode.
 await page.getByRole('button',{name:'表示設定',exact:true}).click();
 const fillMenu=page.getByRole('menu',{name:'記録の表示設定'});
 await expect(fillMenu.getByRole('menuitemradio',{name:'0.6倍'})).toHaveAttribute('aria-checked','true');
 await expect(fillMenu.getByRole('menuitemradio',{name:'原色'})).toHaveAttribute('aria-checked','false');
 await fillMenu.getByRole('menuitemradio',{name:'原色'}).click();
 await expect(fillMenu).toHaveCount(0);
 expectColor(await markAfterReload.evaluate(el=>getComputedStyle(el).backgroundColor),ACCENT_RGB);
 await expect(markAfterReload.locator('.tag-label')).toHaveCSS('color','rgb(39, 43, 42)');
 expect(await page.evaluate(()=>localStorage.getItem('sizuku-tag-dot-fill'))).toBe('100');
 expect(await page.evaluate(()=>document.documentElement.dataset.tagDotFill)).toBe('100');
 await page.reload();
 const markFullStrength=page.locator('.journal-entry .entry-tags .tag-mark').first();
 expectColor(await markFullStrength.evaluate(el=>getComputedStyle(el).backgroundColor),ACCENT_RGB);
 expect(await page.evaluate(()=>document.documentElement.dataset.tagDotFill)).toBe('100');
 // Switch back to pills; the same tag keeps the same accent color.
 await page.getByRole('button',{name:'表示設定',exact:true}).click();
 await page.getByRole('menuitemradio',{name:'ドット型'}).waitFor();
 await expect(page.getByRole('menuitemradio',{name:'ドット型'})).toHaveAttribute('aria-checked','true');
 await page.getByRole('menuitemradio',{name:'ピル型'}).click();
 await expect(page.locator('.journal-entry .entry-tags .tag-mark').first()).toHaveCSS('border-radius','999px');
 await page.reload();
 await expect(page.locator('.journal-entry .entry-tags .tag-mark').first()).toHaveCSS('border-radius','999px');
 // The ⋮ trigger is not shown on other screens.
 await page.getByRole('button',{name:'メニューを開く'}).click();
 await page.getByRole('navigation').getByRole('button',{name:'カレンダー',exact:true}).click();
 await expect(page.getByRole('button',{name:'表示設定',exact:true})).toHaveCount(0);
});
test('underline display runs the accent underline under the quantity too',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('数量つきタグの確認');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('button',{name:'散歩',exact:true}).click();
 await dialog.getByRole('spinbutton',{name:'散歩の数量・強度'}).fill('3');
 await page.getByRole('button',{name:'閉じる',exact:true}).click();
 await chooseRating(page);
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const mark=page.locator('.journal-entry .entry-tags .tag-mark').first();
 const quantity=mark.locator('b');
 await expect(quantity).toBeVisible();
 await expect(quantity).toHaveText(/×3/);
 // Pill display: nothing underlines the quantity.
 await expect(quantity).toHaveCSS('text-decoration-line','none');
 // Underline display: the underline covers the number as well, in the same accent color as the name.
 await page.getByRole('button',{name:'表示設定',exact:true}).click();
 await page.getByRole('menuitemradio',{name:'アンダーライン型'}).click();
 await expect(quantity).toHaveCSS('text-decoration-line','underline');
 await expect(quantity).toHaveCSS('text-decoration-color',ACCENT);
 // Dot display: the quantity loses its underline too; the mark keeps the
 // pill frame, the whole mark is filled with the accent at the default
 // strength 0.6, and the group dot stays at the head of the mark
 // (before the name and the quantity), with no tail element.
 await page.getByRole('button',{name:'表示設定',exact:true}).click();
 await page.getByRole('menuitemradio',{name:'ドット型'}).click();
 await expect(mark).toHaveCSS('border-radius','999px');
 expectColor(await mark.evaluate(el=>getComputedStyle(el).backgroundColor),ACCENT_FILL);
 await expect(quantity).toHaveCSS('text-decoration-line','none');
 await expect(mark.locator('.tag-group-dot')).toBeVisible();
 const leadDot=await mark.locator('.tag-group-dot').evaluate(el=>{const s=getComputedStyle(el);return {width:s.width,backgroundColor:s.backgroundColor};});
 expect(leadDot.width).toBe('7px');expect(leadDot.backgroundColor).toBe(GROUP);
 const noDotTail=await mark.evaluate(el=>getComputedStyle(el,'::after').content);
 expect(noDotTail).toBe('none');
});
