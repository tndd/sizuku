import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {demoArchive,DEMO_REFERENCE_DATE} from '../lib/demo.ts';
import {dateOf,distribution,dailyRating,tagValue,validateArchive,todayKey,recordRating} from '../lib/model.ts';
const fixture=demoArchive(DEMO_REFERENCE_DATE);
// Independent grouping uses the explicit +09 timestamp, not the app's date helper.
const groups=new Map();
for(const r of fixture.records){const day=r.at.slice(0,10);if(!groups.has(day))groups.set(day,[]);groups.get(day).push(r);}
test('730-day fixed snapshot has exact independently counted coverage and five-level observations',()=>{
 assert.deepEqual(validateArchive(fixture),fixture);
 assert.equal(createHash('sha256').update(JSON.stringify(fixture)).digest('hex'),'ab5dbd64878706944b9f1a3a86b24aacf2149dd1a67e60df8daa7d533f733ac4');
 assert.equal(fixture.records.length,2037);assert.equal(groups.size,662);assert.equal(730-groups.size,68);
 assert.equal([...groups.keys()][0],'2024-10-19');assert.equal([...groups.keys()].at(-1),'2026-10-18');
 assert.equal(new Set(fixture.records.map(r=>r.id)).size,2037);
 const bins=[1,2,3,4,5].map(s=>fixture.records.filter(r=>recordRating(r)===s).length);
 assert.deepEqual(bins,[81,299,1052,497,108]);assert.deepEqual(distribution(fixture.records).bins,bins);
 assert.equal(fixture.records.filter(r=>!r.ratingExplicit).length,479);
 const tagOnly=[...groups.entries()].filter(([,rows])=>rows.every(r=>!r.ratingExplicit&&!r.note));assert.equal(tagOnly.length,63);
 for(const [day,rows]of tagOnly){assert.equal(distribution(rows).n,rows.length);assert.equal(dailyRating(rows,day),3);}
 assert.equal(distribution([]).n,0);assert.equal(dailyRating([],'2024-10-27'),null);
 assert.deepEqual([...new Set([...groups.values()].map(rs=>rs.length))].sort(),[1,2,3,4,5]);
});
test('all timestamps use Tokyo calendar boundaries and anchors shift without altering observations',()=>{
 const shifted=demoArchive('2026-10-19');
 assert.deepEqual(shifted.records.map(({at,...r})=>r),fixture.records.map(({at,...r})=>r));
 for(let i=0;i<fixture.records.length;i++){
  const r=fixture.records[i];assert.equal(dateOf(r),r.at.slice(0,10));assert.ok(r.at.endsWith('+09:00'));
  assert.equal(Date.parse(shifted.records[i].at)-Date.parse(r.at),86400000);
  assert.ok(Date.parse(r.at)<=Date.parse('2026-10-18T00:00:00+09:00'));
 }
 assert.equal(todayKey(new Date('2026-10-17T15:00:00Z')),'2026-10-18');
 assert.deepEqual(demoArchive(DEMO_REFERENCE_DATE),fixture);
});
test('medication is a later tag-only event after explicitly low observations',()=>{
 const medication=fixture.records.filter(r=>r.tags.includes('服薬'));assert.equal(medication.length,64);
 for(const med of medication){const same=groups.get(med.at.slice(0,10));const prior=same.filter(r=>Date.parse(r.at)<Date.parse(med.at));assert.ok(prior.some(r=>r.ratingExplicit&&r.rating<=2&&r.tags.includes('頭痛')));assert.equal(recordRating(med),3);assert.ok(same.some(r=>Date.parse(r.at)>Date.parse(med.at))); }
 assert.equal(tagValue(fixture.records,'服薬','entries'),64);assert.equal(tagValue(fixture.records,'服薬','quantity'),94);
 assert.equal(tagValue(fixture.records,'睡眠','entries'),662);assert.equal(tagValue(fixture.records,'睡眠','quantity'),4496);
 assert.equal(tagValue(fixture.records,'散歩','entries'),136);assert.equal(tagValue(fixture.records,'散歩','quantity'),200);
 for(const r of fixture.records)for(const [tag,q]of Object.entries(r.quantities??{})){assert.ok(r.tags.includes(tag));assert.ok(Number.isInteger(q)&&q>0);assert.ok(fixture.catalog.tags.some(t=>t.name===tag));}
 assert.ok(fixture.catalog.tags.every(t=>t.quantified));
 assert.deepEqual([...new Set(medication.map(r=>r.quantities.服薬))].sort(),[1,2]);
});

test('device-local demo dates survive UTC, Tokyo, DST and year boundaries',async()=>{
 const {execFileSync}=await import('node:child_process');
 const source=`
  import assert from 'node:assert/strict';
  import {demoArchive} from './lib/demo.ts';
  import {localDateOf,dailyRating} from './lib/model.ts';
  import {automaticDayScore} from './lib/calendar-scoring.ts';
  if(process.env.TZ==='America/Los_Angeles'){
   assert.equal(automaticDayScore('2026-03-08',[],new Date('2026-03-10'),6,1,true).elapsedHours,23);
   assert.equal(automaticDayScore('2026-11-01',[],new Date('2026-11-03'),6,1,true).elapsedHours,25);
  }
  for(const anchor of ['2026-03-09','2026-11-02','2026-01-01']){
   const a=demoArchive(anchor,true),reference=demoArchive(anchor,false),midnight=new Date(anchor+'T00:00:00');
   assert.equal(localDateOf(a.records.at(-1)),anchor);
   for(let i=0;i<a.records.length;i++){const r=a.records[i];assert.equal(localDateOf(r),reference.records[i].at.slice(0,10));assert.ok(Date.parse(r.at)<=midnight.getTime());}
   assert.equal(dailyRating(a.records,anchor,midnight,true),3);
   assert.equal(new Set(a.records.map(r=>localDateOf(r))).size,662);
  }
 `;
 for(const TZ of ['UTC','Asia/Tokyo','America/Los_Angeles'])execFileSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',source],{cwd:new URL('..',import.meta.url),env:{...process.env,TZ},stdio:'pipe'});
});


test('sparse, recent-only and window-limited tags count legacy defaults as neutral',()=>{
 const occurrences=name=>fixture.records.filter(r=>r.tags.includes(name));
 assert.equal(occurrences('旅行').length,2);
 assert.equal(occurrences('ストレッチ').length,4);
 assert.ok(occurrences('ストレッチ').every(r=>r.at.slice(0,10)>='2026-09-28'));
 assert.equal(occurrences('通院').length,3);
 assert.ok(occurrences('通院').every(r=>r.at.slice(0,10)>='2025-08-15'&&r.at.slice(0,10)<='2025-09-14'));
 assert.equal(occurrences('音楽').length,547);
 assert.equal([...groups.values()].filter(rows=>rows.every(r=>!r.ratingExplicit)).length,91);
 const missingLater=occurrences('服薬').filter(m=>!groups.get(m.at.slice(0,10)).some(r=>Date.parse(r.at)>Date.parse(m.at)&&r.ratingExplicit));
 assert.equal(missingLater.length,3);
 for(const med of missingLater){const later=groups.get(med.at.slice(0,10)).filter(r=>Date.parse(r.at)>Date.parse(med.at));assert.equal(distribution(later).n,later.length);}
});

test('fixed-reference serialized dataset has a versioned regression hash',async()=>{const {createHash}=await import('node:crypto');assert.equal(createHash('sha256').update(JSON.stringify(fixture)).digest('hex'),'ab5dbd64878706944b9f1a3a86b24aacf2149dd1a67e60df8daa7d533f733ac4');});
