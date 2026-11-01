import {test,expect,type Page} from '@playwright/test';

// The tag panel can pin a new record to a chosen date and time
// (mock sizuku-37): a small clock at the right end of the frequent-tags
// heading opens a popup with separate date and time fields, OK turns
// the clock into a digest of the chosen moment, and the panel's send
// posts with that timestamp. The fields are split so a time edit can
// never drag the month along (the editor's combined-field accident).
// "Now" is pinned: 2026-10-21T12:00:00Z is 21:00 in Asia/Tokyo.
const NOW=new Date('2026-10-21T12:00:00Z');

// The pinned clock still advances in real time from the installed
// point, so "posted at now" is a window around NOW, not one string.
async function expectPostedAtNow(entry:ReturnType<Page['locator']>){
 const at=(await entry.locator('time').getAttribute('datetime'))!;
 const delta=Date.parse(at)-NOW.getTime();
 expect(delta).toBeGreaterThanOrEqual(0);
 expect(delta).toBeLessThan(5*60*1000);
}

async function openPanel(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'タグを選択',exact:true});
 await expect(dialog).toBeVisible();
 return dialog;
}
const popupOf=(page:Page)=>page.getByRole('dialog',{name:'記録の日時'});

async function chooseDatetime(dialog:ReturnType<Page['getByRole']>,page:Page,date:string,time:string){
 await dialog.getByRole('button',{name:'日時を指定',exact:true}).click();
 const popup=popupOf(page);
 await expect(popup).toBeVisible();
 await popup.getByLabel('記録の日付',{exact:true}).fill(date);
 await popup.getByLabel('記録の時刻',{exact:true}).fill(time);
 await popup.getByRole('button',{name:'OK',exact:true}).click();
 await expect(popup).toHaveCount(0);
}

test.beforeEach(async({page})=>{await page.clock.install({time:NOW});});

test('panel send posts at the chosen date and time',async({page})=>{
 const dialog=await openPanel(page);
 await dialog.getByRole('button',{name:'日時を指定',exact:true}).click();
 const popup=popupOf(page);
 await expect(popup).toBeVisible();
 // Unset, the fields start from today's date and the current time.
 await expect(popup.getByLabel('記録の日付',{exact:true})).toHaveValue('2026-10-21');
 await expect(popup.getByLabel('記録の時刻',{exact:true})).toHaveValue('21:00');
 await popup.getByLabel('記録の日付',{exact:true}).fill('2026-10-20');
 await popup.getByLabel('記録の時刻',{exact:true}).fill('08:30');
 await popup.getByRole('button',{name:'OK',exact:true}).click();
 await expect(popup).toHaveCount(0);
 // The clock became the digest of the chosen moment, always visible.
 await expect(dialog.getByRole('button',{name:'日時を指定：10/20 8:30'})).toBeVisible();
 await dialog.locator('.tag-picker-note').getByRole('textbox',{name:'記録するひとこと',exact:true}).fill('朝の薬');
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const entry=page.locator('.day-section[data-day="2026-10-20"] .journal-entry');
 await expect(entry).toHaveCount(1);
 await expect(entry).toContainText('朝の薬');
 await expect(entry.locator('time')).toHaveAttribute('datetime','2026-10-20T08:30:00+09:00');
});

test('panel send without a chosen datetime posts at the current time',async({page})=>{
 const dialog=await openPanel(page);
 await dialog.locator('.tag-picker-note').getByRole('textbox',{name:'記録するひとこと',exact:true}).fill('いまの記録');
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const entry=page.locator('.day-section[data-day="2026-10-21"] .journal-entry');
 await expect(entry).toHaveCount(1);
 await expectPostedAtNow(entry);
});

test('cancelling the popup leaves the datetime unset',async({page})=>{
 const dialog=await openPanel(page);
 await dialog.getByRole('button',{name:'日時を指定',exact:true}).click();
 const popup=popupOf(page);
 await popup.getByLabel('記録の時刻',{exact:true}).fill('08:30');
 await popup.getByRole('button',{name:'キャンセル',exact:true}).click();
 await expect(popup).toHaveCount(0);
 // Still just the clock; nothing was committed, and a send from here
 // posts at the current time.
 await expect(dialog.getByRole('button',{name:'日時を指定',exact:true})).toBeVisible();
 await expect(dialog.locator('.panel-datetime-digest')).toHaveCount(0);
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expectPostedAtNow(page.locator('.journal-entry'));
});

test('a future datetime is rejected in the popup and never committed',async({page})=>{
 const dialog=await openPanel(page);
 await dialog.getByRole('button',{name:'日時を指定',exact:true}).click();
 const popup=popupOf(page);
 // Same day (the date field's max allows it) but later than the
 // pinned 21:00 "now": the OK-time check must stop it.
 await popup.getByLabel('記録の時刻',{exact:true}).fill('23:59');
 await popup.getByRole('button',{name:'OK',exact:true}).click();
 await expect(popup.getByRole('alert')).toHaveText('未来の時刻には記録できません');
 await expect(popup).toBeVisible();
 await popup.getByRole('button',{name:'キャンセル',exact:true}).click();
 await expect(popup).toHaveCount(0);
 await expect(dialog.getByRole('button',{name:'日時を指定',exact:true})).toBeVisible();
 await expect(dialog.locator('.panel-datetime-digest')).toHaveCount(0);
});

test('the choice survives closing the panel and resets after sending',async({page})=>{
 const dialog=await openPanel(page);
 await chooseDatetime(dialog,page,'2026-10-20','08:30');
 await expect(dialog.getByRole('button',{name:'日時を指定：10/20 8:30'})).toBeVisible();
 // 閉じる keeps the choice, like the rest of the draft.
 await dialog.getByRole('button',{name:'閉じる',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'日時を指定：10/20 8:30'})).toBeVisible();
 await dialog.getByRole('button',{name:'送信',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const entry=page.locator('.day-section[data-day="2026-10-20"] .journal-entry');
 await expect(entry).toHaveCount(1);
 await expect(entry.locator('time')).toHaveAttribute('datetime','2026-10-20T08:30:00+09:00');
 // After the send the control is back to the bare clock.
 await page.getByRole('button',{name:'タグを選択',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'日時を指定',exact:true})).toBeVisible();
 await expect(dialog.locator('.panel-datetime-digest')).toHaveCount(0);
});
