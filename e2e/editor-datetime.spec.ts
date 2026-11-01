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

test('date and time stay on one row with their own picker icons, even at 320px',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 await page.addInitScript(()=>{
  const w=window as unknown as{__pickerCalls:string[]};
  w.__pickerCalls=[];
  HTMLInputElement.prototype.showPicker=function(this:HTMLInputElement){w.__pickerCalls.push(this.type);};
 });
 const entry=await createRecord(page);
 const dialog=await openEditor(page,entry);
 const dateField=dialog.locator('input[type=date]'),timeField=dialog.locator('input[type=time]');
 const dateBox=await dateField.boundingBox(),timeBox=await timeField.boundingBox();
 expect(dateBox).not.toBeNull();expect(timeBox).not.toBeNull();
 // One row: the two fields share their top edge instead of stacking.
 expect(Math.abs(dateBox!.y-timeBox!.y)).toBeLessThanOrEqual(1);
 // Each field is identifiable at a glance: calendar for the date, clock
 // for the time, and each icon opens that field's native picker.
 const dateIcon=dialog.getByRole('button',{name:'カレンダーで日付を選ぶ'});
 const timeIcon=dialog.getByRole('button',{name:'時計で時刻を選ぶ'});
 await expect(dateIcon).toBeVisible();await expect(timeIcon).toBeVisible();
 await dateIcon.click();await timeIcon.click();
 await expect.poll(()=>page.evaluate(()=>(window as unknown as{__pickerCalls:string[]}).__pickerCalls)).toEqual(['date','time']);
 // Nothing spills sideways: not out of the dialog, not out of the
 // document, and neither field's right edge passes the dialog's right
 // edge — on the real device the native picker anchors to its field, so
 // a field that stays inside keeps its picker on screen too.
 const overflow=await dialog.evaluate(el=>el.scrollWidth-el.clientWidth);
 expect(overflow).toBeLessThanOrEqual(0);
 const docOverflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 expect(docOverflow).toBeLessThanOrEqual(0);
 const dialogBox=await dialog.boundingBox();
 expect(dialogBox).not.toBeNull();
 expect(dateBox!.x+dateBox!.width).toBeLessThanOrEqual(dialogBox!.x+dialogBox!.width+0.5);
 expect(timeBox!.x+timeBox!.width).toBeLessThanOrEqual(dialogBox!.x+dialogBox!.width+0.5);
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
