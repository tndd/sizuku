import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeFutureImpact} from '../lib/statistics/future-impact.ts';
import {shiftDay} from '../lib/model.ts';

// 16 consecutive days. Every record on a day carries that day's rating, so
// each day's mean rating is the day rating itself and expectations can be
// stated in per-day mean terms (Issue #154 plan B: no day score involved).
const dayRating={1:3,2:5,3:5,4:5,5:5,6:5,7:5,8:5,9:5,10:5,11:5,12:3,13:1,14:1,15:1,16:1};
let seq=0;
const rec=(day,hour,tags=[])=>({id:`00000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`,at:`2026-09-${String(day).padStart(2,'0')}T${String(hour).padStart(2,'0')}:00:00+09:00`,rating:dayRating[day],ratingExplicit:true,note:'',tags});
const records=[];
for(let day=1;day<=16;day++)for(const hour of [0,2,4,6,8,10,12,14,16,18,20,22])records.push(rec(day,hour));
const put=(day,hour,tags)=>{const row=records.find(r=>r.at.startsWith(`2026-09-${String(day).padStart(2,'0')}T${String(hour).padStart(2,'0')}`));row.tags=tags;};
for(let day=1;day<=10;day++){put(day,0,['良い','一緒']);put(day,2,['別々']);}
for(let day=5;day<=10;day++)put(day,4,['参考']);
for(let day=11;day<=15;day++)put(day,6,['悪い']);
for(let day=1;day<=3;day++)put(day,8,['少し']);
for(let day=1;day<=12;day++){put(day,10,['朝']);records.push(rec(day,21,['夜']));}
put(16,0,['最終']);
const now=new Date('2026-10-01T00:00:00+09:00');
const run=(rows=records,tags=[])=>analyzeFutureImpact(rows,tags,{timeZone:'Asia/Tokyo',now});
const dayKey=(day)=>`2026-09-${String(day).padStart(2,'0')}`;

test('baseline is the mean of the per-day mean ratings',()=>{
 const perDay=Object.values(dayRating);
 assert.deepEqual(perDay,[3,5,5,5,5,5,5,5,5,5,5,3,1,1,1,1]);
 assert.equal(run().baseline,perDay.reduce((a,b)=>a+b,0)/16);
 assert.equal(run().baseline,3.75);
});

test('impact is built from per-day mean ratings, not the decayed day score',()=>{
 // Constructed so every quantity is exact: day means are 2, 4 and 2, so the
 // baseline is 8/3 and the tag's next-day mean is exactly 4.
 let n=0;
 const r=(day,hour,rating,ratingExplicit,tags=[])=>({id:`10000000-0000-4000-8000-${String(++n).padStart(12,'0')}`,at:`2026-09-${String(day).padStart(2,'0')}T${String(hour).padStart(2,'0')}:00:00+09:00`,rating,ratingExplicit,note:'',tags});
 const rows=[
  r(1,9,2,true,['対象']),                 // day 1 mean = 2
  r(2,22,5,true),r(2,23,1,false),          // day 2: effective ratings 5 and 3 (unmarked counts as 3) -> mean = 4
  r(3,9,1,true),r(3,10,1,true),r(3,11,4,true), // day 3 mean = 2
 ];
 // A single late-evening 5 would pull the calendar day score well below 5
 // (decay to 3, then rounding); the per-day mean keeps it at face value.
 const result=analyzeFutureImpact(rows,[],{timeZone:'Asia/Tokyo',now});
 assert.equal(result.baseline,8/3);
 const target=result.singles.find(s=>s.tag==='対象');
 assert.equal(target.days,1);
 assert.equal(target.nextDayMean,4);
 assert.equal(target.impact,4-8/3);
});

test('single impact is the next-day mean minus the baseline, tiered by counted days',()=>{
 const {singles}=run();
 const good=singles.find(s=>s.tag==='良い');
 assert.equal(good.days,10);assert.equal(good.tier,'ranked');assert.equal(good.nextDayMean,5);assert.equal(good.impact,5-3.75);
 const reference=singles.find(s=>s.tag==='参考');
 assert.equal(reference.days,6);assert.equal(reference.tier,'reference');assert.equal(reference.impact,5-3.75);
 const bad=singles.find(s=>s.tag==='悪い');
 assert.equal(bad.days,5);assert.equal(bad.tier,'reference');assert.equal(bad.nextDayMean,1.4);assert.equal(bad.impact,1.4-3.75);
 const few=singles.find(s=>s.tag==='少し');
 assert.equal(few.days,3);assert.equal(few.tier,'insufficient');assert.equal(few.impact,5-3.75);
 const last=singles.find(s=>s.tag==='最終');
 assert.equal(last.days,0);assert.equal(last.tier,'insufficient');assert.equal(last.impact,null);
 // Ranked rows come before reference rows, which come before insufficient rows.
 const tiers=singles.map(s=>s.tier);
 assert.deepEqual(tiers,[...tiers].sort((a,b)=>({ranked:0,reference:1,insufficient:2}[a])-({ranked:0,reference:1,insufficient:2}[b])));
});

test('factual garnish only for ranked rows: time band concentration, no invented weekday claim',()=>{
 const good=run().singles.find(s=>s.tag==='良い');
 assert.equal(good.bandNote,'深夜に多い');
 assert.equal(good.weekdayNote,null);
 const reference=run().singles.find(s=>s.tag==='参考');
 assert.equal(reference.bandNote,null);assert.equal(reference.weekdayNote,null);
});

test('combos only count pairs attached to the same record',()=>{
 const {combos}=run();
 const pair=combos.find(c=>c.tags.includes('良い')&&c.tags.includes('一緒'));
 assert.ok(pair);assert.equal(pair.days,10);assert.equal(pair.tier,'ranked');assert.equal(pair.impact,5-3.75);
 assert.equal(combos.some(c=>c.tags.includes('別々')),false);
});

test('chains follow same-day order and need ten base days',()=>{
 const {chains}=run();
 const chain=chains.find(c=>c.from==='朝'&&c.to==='夜');
 assert.ok(chain);assert.equal(chain.baseDays,12);assert.equal(chain.followDays,12);assert.equal(chain.share,1);assert.equal(chain.atNight,true);
 assert.equal(chains.some(c=>c.from==='夜'&&c.to==='朝'),false);
});

test('empty input has no baseline and no rows',()=>{
 const result=run([]);
 assert.equal(result.baseline,null);assert.deepEqual(result.singles,[]);assert.deepEqual(result.combos,[]);assert.deepEqual(result.chains,[]);
});

test('a tag day whose next day has no records is not counted',()=>{
 const rows=[rec(1,0,['単独'])];
 const single=run(rows).singles.find(s=>s.tag==='単独');
 assert.equal(single.days,0);assert.equal(single.tier,'insufficient');
 assert.equal(shiftDay(dayKey(1),1),'2026-09-02');
});
