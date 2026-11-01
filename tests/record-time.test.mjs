import test from 'node:test';
import assert from 'node:assert/strict';
import {tokyoDateTimeInputValue,tokyoDateInputValue,tokyoTimeInputValue,recordAtFromTokyoInput,recordAtFromTokyoParts,assertRecordAtNotFuture,tokyoDigestLabel} from '../lib/record-time.ts';
import {emptyArchive,replaceRecord,dateOf,dayRecords} from '../lib/model.ts';

test('input value is the Asia/Tokyo wall clock regardless of the stored offset',()=>{
 assert.equal(tokyoDateTimeInputValue('2026-10-19T10:00:00+09:00'),'2026-10-19T10:00');
 assert.equal(tokyoDateTimeInputValue('2026-10-21T00:00:00Z'),'2026-10-21T09:00');
 // UTC では前日でも、東京では翌日になるケース。
 assert.equal(tokyoDateTimeInputValue('2026-10-19T15:30:00Z'),'2026-10-20T00:30');
});

test('input value round-trips to an offset ISO string without shifting',()=>{
 for(const value of ['2026-10-19T10:00','2026-01-01T00:00','2026-12-31T23:59']){
  const at=recordAtFromTokyoInput(value);
  assert.equal(at,`${value}:00+09:00`);
  assert.equal(tokyoDateTimeInputValue(at),value);
 }
});

test('date and time fields split the Tokyo wall clock independently',()=>{
 assert.equal(tokyoDateInputValue('2026-10-19T10:00:00+09:00'),'2026-10-19');
 assert.equal(tokyoTimeInputValue('2026-10-19T10:00:00+09:00'),'10:00');
 // UTC の前日が東京では翌日になるケースでも、日付と時刻は同じ壁時計から割れる。
 assert.equal(tokyoDateInputValue('2026-10-19T15:30:00Z'),'2026-10-20');
 assert.equal(tokyoTimeInputValue('2026-10-19T15:30:00Z'),'00:30');
});

test('date and time fields compose back without touching the other half',()=>{
 assert.equal(recordAtFromTokyoParts('2026-10-19','10:00'),recordAtFromTokyoInput('2026-10-19T10:00'));
 assert.equal(recordAtFromTokyoParts('2026-10-19','10:00'),'2026-10-19T10:00:00+09:00');
 // 時刻だけを差し替えても日付は元の値を保ち、日付だけを差し替えても時刻は保つ。
 assert.equal(recordAtFromTokyoParts('2026-10-19','23:59'),'2026-10-19T23:59:00+09:00');
 assert.equal(recordAtFromTokyoParts('2026-12-31','10:00'),'2026-12-31T10:00:00+09:00');
});

test('invalid date or time field values are rejected',()=>{
 for(const [date,time] of [['','10:00'],['2026-10-19',''],['2026-02-30','10:00'],['2026-13-01','10:00'],['2026-10-19','25:00'],['2026/10/19','10:00'],['2026-10-19','10時00分']]){
  assert.throws(()=>recordAtFromTokyoParts(date,time),/日時/);
 }
});

test('invalid input values are rejected',()=>{
 for(const value of ['','2026-10-19 10:00','2026-02-30T10:00','2026-13-01T10:00','2026-10-19T25:00','not-a-date']){
  assert.throws(()=>recordAtFromTokyoInput(value),/日時/);
 }
});

test('digest label drops padding and shows the year only outside the current Tokyo year',()=>{
 const now=new Date('2026-11-01T12:00:00+09:00');
 assert.equal(tokyoDigestLabel('2026-11-01T09:03:00+09:00',now),'11/1 9:03');
 assert.equal(tokyoDigestLabel('2026-01-05T00:30:00+09:00',now),'1/5 0:30');
 assert.equal(tokyoDigestLabel('2026-12-31T23:59:00+09:00',now),'12/31 23:59');
 assert.equal(tokyoDigestLabel('2027-11-01T09:03:00+09:00',now),'2027/11/1 9:03');
 assert.equal(tokyoDigestLabel('2025-12-31T23:59:00+09:00',now),'2025/12/31 23:59');
 // 「今年」は東京の年で決まる: UTC では 2025 年でも東京では 2026 年。
 const newYear=new Date('2025-12-31T16:00:00Z');
 assert.equal(tokyoDigestLabel('2026-01-01T00:30:00+09:00',newYear),'1/1 0:30');
 assert.equal(tokyoDigestLabel('2025-12-31T23:30:00+09:00',newYear),'2025/12/31 23:30');
});

test('future record times are rejected with the schema message, present is allowed',()=>{
 const now=new Date('2026-10-27T12:00:00+09:00');
 assert.doesNotThrow(()=>assertRecordAtNotFuture('2026-10-27T12:00:00+09:00',now));
 assert.throws(()=>assertRecordAtNotFuture('2026-10-27T12:02:00+09:00',now),/未来の時刻には記録できません/);
});

test('editing the time moves the record across days and every derivation follows',()=>{
 const original={id:'00000000-0000-4000-8000-000000000071',at:'2026-10-19T10:00:00+09:00',rating:4,ratingExplicit:true,note:'移動する記録',tags:['散歩']};
 const base={...emptyArchive(),records:[original]};
 const next={...original,at:recordAtFromTokyoInput('2026-10-20T00:30')};
 const result=replaceRecord(base,original,next);
 assert.equal(result.records[0].at,'2026-10-20T00:30:00+09:00');
 assert.equal(dateOf(result.records[0]),'2026-10-20');
 assert.deepEqual(dayRecords(result.records,'2026-10-19'),[]);
 assert.deepEqual(dayRecords(result.records,'2026-10-20').map(r=>r.id),[original.id]);
});
