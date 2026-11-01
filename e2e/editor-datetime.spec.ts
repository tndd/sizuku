import {test,expect,type Page} from '@playwright/test';

// The editor edits the record's date and time in separate fields, so a time
// change can never drag the date along with it (the combined datetime-local
// field once saved a shifted month together with an intended time tweak,
// moving the record to the 1st of a past month). "Now" is pinned so the
// record's Tokyo wall clock and the future check are exact:
// 2026-10-21T12:00:00Z is 21:00 in Asia/Tokyo.
const NOW=new Date('2026-10-21T12:00:00Z');

// The spec's own reading of the stored instant: the Tokyo wall-clock date
// and time the two fields must show, and the string a save must compose.
function tokyoParts(at:string){
 const values:Record<string,string>={};
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 for(const part of fmt.formatToParts(new Date(at)))values[part.type]=part.value;
 return {date:`${values.year}-${values.month}-${values.day}`,time:`${values.hour}:${values.minute}`};
}
const composed=(date:string,time:string)=>`${date}T${time}:00+09:00`;

async function createRecord(page:Page){
 await page.goto('/');
 await page.getByRole('textbox',{name:'記録するひとこと'}).fill('日時を分けて編集する対象');
 await page.getByRole('button',{name:'記録を送信',exact:true}).click();
 const entry=page.locator('.journal-entry').last();
 await expect(entry.locator('time')).toHaveAttribute('datetime',/.+/);
 return entry;
}

async function openEditor(page:Page,entry:ReturnType<Page['locator']>){
 await entry.locator('.bubble,.entry-rating-bar').click({position:{x:8,y:8}});
 await expect(entry.locator('.entry-edit')).toHaveCSS('opacity','1');
 await entry.locator('.entry-edit').click();
 const dialog=page.getByRole('dialog',{name:'記録を編集'});
 await expect(dialog).toBeVisible();
 return dialog;
}

test.beforeEach(async({page})=>{await page.clock.install({time:NOW});});

test('changing only the time keeps the date and the record identity',async({page})=>{
 const entry=await createRecord(page);
 const id=(await entry.getAttribute('data-record-id'))!;
 const at=(await entry.locator('time').getAttribute('datetime'))!;
 const {date,time}=tokyoParts(at);
 const dialog=await openEditor(page,entry);
 // The combined field is gone; the two fields show the record's own halves.
 await expect(dialog.locator('input[type=datetime-local]')).toHaveCount(0);
 const dateField=dialog.locator('input[type=date]'),timeField=dialog.locator('input[type=time]');
 await expect(dateField).toHaveCount(1);await expect(timeField).toHaveCount(1);
 await expect(dateField).toHaveValue(date);await expect(timeField).toHaveValue(time);
 const newTime=time==='09:15'?'10:45':'09:15';
 await timeField.fill(newTime);
 await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await expect(entry).toHaveAttribute('data-record-id',id);
 await expect(entry.locator('time')).toHaveAttribute('datetime',composed(date,newTime));
 await expect(page.locator(`.day-section[data-day="${date}"] [data-record-id="${id}"]`)).toHaveCount(1);
});

test('changing only the date keeps the time and moves the same record',async({page})=>{
 const entry=await createRecord(page);
 const id=(await entry.getAttribute('data-record-id'))!;
 const at=(await entry.locator('time').getAttribute('datetime'))!;
 const {date,time}=tokyoParts(at);
 const dialog=await openEditor(page,entry);
 await dialog.locator('input[type=date]').fill('2026-10-19');
 await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.journal-entry')).toHaveCount(1);
 await expect(entry).toHaveAttribute('data-record-id',id);
 await expect(entry.locator('time')).toHaveAttribute('datetime',composed('2026-10-19',time));
 await expect(page.locator(`.day-section[data-day="2026-10-19"] [data-record-id="${id}"]`)).toHaveCount(1);
 await expect(page.locator(`.day-section[data-day="${date}"] [data-record-id="${id}"]`)).toHaveCount(0);
});

test('saving without changes keeps the stored timestamp byte for byte',async({page})=>{
 const entry=await createRecord(page);
 const at=(await entry.locator('time').getAttribute('datetime'))!;
 const dialog=await openEditor(page,entry);
 await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await expect(entry.locator('time')).toHaveAttribute('datetime',at);
 await page.reload();
 await expect(page.locator('.journal-entry').last().locator('time')).toHaveAttribute('datetime',at);
});

test('a future time is rejected with the existing message and nothing is saved',async({page})=>{
 const entry=await createRecord(page);
 const at=(await entry.locator('time').getAttribute('datetime'))!;
 const {date}=tokyoParts(at);
 const dialog=await openEditor(page,entry);
 // Same day (the date field's max allows it) but later than the pinned
 // 21:00 "now": the save-time check, not the field, must stop it.
 await expect(dialog.locator('input[type=date]')).toHaveValue(date);
 await dialog.locator('input[type=time]').fill('23:59');
 await dialog.getByRole('button',{name:'変更を保存',exact:true}).click();
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('alert')).toHaveText('未来の時刻には記録できません');
 await dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();
 await expect(entry.locator('time')).toHaveAttribute('datetime',at);
});
