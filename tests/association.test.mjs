import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTagAssociations } from '../lib/statistics/association.ts';
const options={timeZone:'UTC',bootstrapSamples:200};
const row=(id,day,rating,tags=[],explicit=true,hour='12:00')=>({id:String(id),at:`${day}T${hour}:00Z`,rating,ratingExplicit:explicit,tags});
const day=n=>new Date(Date.UTC(2024,0,1+n)).toISOString().slice(0,10);
const run=(records,tags=['tag'],extra={})=>analyzeTagAssociations(records,tags,{...options,...extra});
function synthetic(seed, shift=0) {
  let state=seed;const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const rows=[];
  for(let d=0;d<730;d++){
    const exposed=random()<.5;
    // Explicit ratings span all 5 ordinal levels. Assignment is independent.
    const u=random();let rating=u<.15?1:u<.3?2:u<.6?3:u<.8?4:5;
    if(exposed)rating=Math.max(1,Math.min(5,rating+shift));
    rows.push(row(d,day(d),rating,exposed?['tag']:[]));
  }
  return rows;
}
test('empty days are absent while legacy default 3 posts count as neutral observations',()=>{
  assert.equal(run([])[0].reasonCodes[0],'no_records');
  const r=run([row(1,day(0),3,['tag'],false),row(2,day(2),3,[],false)])[0];
  assert.equal(r.estimatePp,null);assert.equal(r.diagnostics.ratedRecords,2);
  assert.deepEqual(r.diagnostics.ordinalCounts,[0,0,2,0,0]);assert.equal(r.diagnostics.missingCalendarDays,1);
  assert.equal(r.diagnostics.observedTagPp,0);
  const legacy=run([row(1,day(0),5,['tag'],false)])[0];
  assert.deepEqual(legacy.diagnostics.ordinalCounts,[0,0,1,0,0]);
});
test('deduplicate events, reject conflicting IDs, ignore quantities in association',()=>{
  const records=synthetic(44,1);const a=run(records)[0];
  const b=run([...records,records[0]])[0];
  assert.equal(b.estimatePp,a.estimatePp);assert.equal(b.diagnostics.duplicateRecords,1);
  assert.deepEqual(b.intervalPp,a.intervalPp);
  assert.throws(()=>run([...records,{...records[0],rating:6}]),/Conflicting/);
  const quantities=run(records.map(r=>({...r,quantities:{tag:999}})))[0];
  assert.equal(a.estimatePp,quantities.estimatePp);
});
test('explicit timezone changes day grouping and invalid timestamps never become today',()=>{
  const rows=[{...row(1,day(0),5,['tag']),at:'2024-01-01T23:30:00Z'},row(2,day(1),1),{...row(3,day(1),3),at:'bad'}];
  assert.equal(run(rows)[0].diagnostics.recordedDays,2);
  assert.equal(run(rows,['tag'],{timeZone:'Asia/Tokyo'})[0].diagnostics.recordedDays,1);
  assert.equal(run(rows)[0].diagnostics.invalidRecords,1);
  assert.throws(()=>run(rows,['tag'],{timeZone:'invalid/timezone'}));
});
test('medication after low-state and natural recovery is withheld, not red or green',()=>{
  const records=[];for(let d=0;d<100;d++){
    records.push(row(`${d}a`,day(d),d%2?1:4,[],true,'07:00'));
    records.push(row(`${d}b`,day(d),3,d%2?['服薬']:[],false,'12:00'));
    records.push(row(`${d}c`,day(d),3,[],true,'21:00'));
  }
  const r=run(records,['服薬'])[0];assert.equal(r.status,'not_estimable');assert.equal(r.estimatePp,null);assert.equal(r.rankBand,null);
  assert.equal(r.reasonCodes[0],'state_responsive_requires_pre_event_and_confirmed_comparator');
  assert.ok(r.diagnostics.observedTagPp<r.diagnostics.observedComparisonPp);
});
test('rare, recent-only, all-days and inseparable co-tags do not create confident rankings',()=>{
  const records=synthetic(1).map((r,i)=>({...r,tags:[...r.tags,'always',...(i===12?['rare']:[]),...(i>725?['recent']:[]),...(r.tags.includes('tag')?['twin']:[])]}));
  const rows=run(records,['tag','twin','always','rare','recent']);
  assert.equal(rows[0].reasonCodes[0],'inseparable_cotags');
  assert.equal(rows[2].reasonCodes[0],'no_comparable_unrecorded');
  for(const r of rows)assert.equal(r.estimatePp,null);
});
test('prior-day confounding with deterministic assignment has no overlap rather than false confidence',()=>{
  const rows=[];let previous=1;
  for(let i=0;i<730;i++){const rating=i%4<2?1:5;rows.push(row(i,day(i),rating,previous===1?['tag']:[]));previous=rating;}
  const r=run(rows)[0];assert.equal(r.estimatePp,null);assert.equal(r.reasonCodes[0],'no_overlap');
});
test('predeclared held-out seeds: known positive and negative shifts recovered; null stays near zero',()=>{
  for(const seed of [71,2909,81001]){
    const positive=run(synthetic(seed,2))[0],negative=run(synthetic(seed,-2))[0],nullResult=run(synthetic(seed,0))[0];
    assert.ok(positive.estimatePp>15,`positive seed ${seed}: ${positive.estimatePp}`);
    assert.ok(negative.estimatePp< -15,`negative seed ${seed}: ${negative.estimatePp}`);
    assert.ok(Math.abs(nullResult.estimatePp)<15,`null seed ${seed}: ${nullResult.estimatePp}`);
    assert.ok(nullResult.intervalPp[0]<=0&&nullResult.intervalPp[1]>=0,`null interval seed ${seed}`);
    for(const r of [positive,negative,nullResult]){
      assert.ok(r.intervalPp[0]<=r.estimatePp&&r.intervalPp[1]>=r.estimatePp);
      assert.equal(r.rankBand,null);assert.ok(r.diagnostics.effectiveDays<=r.diagnostics.recordedDays);
    }
  }
});
test('ordering does not affect output and revision changes on edited observations',()=>{
  const records=synthetic(99,1),a=run(records),b=run([...records].reverse());
  assert.deepEqual(a,b);
  assert.notEqual(a[0].dataRevision,run(records.map((r,i)=>i? r:{...r,rating:r.rating===1?5:1}))[0].dataRevision);
});
test('invalid bootstrap options fail explicitly rather than return NaN confidence ranges',()=>{
  assert.throws(()=>run(synthetic(8),['tag'],{bootstrapSamples:NaN}),/bootstrapSamples/);
  assert.throws(()=>run(synthetic(8),['tag'],{seed:Infinity}),/seed/);
});
test('calendar outlier fails boundedly without silently dropping the observation',()=>{
  const r=run([...synthetic(5),row('outlier','9999-01-01',5)])[0];
  assert.equal(r.status,'not_estimable');assert.equal(r.reasonCodes[0],'calendar_span_too_large');
  assert.equal(r.diagnostics.recordedDays,731);assert.equal(r.intervalPp,null);
});
test('impossible calendar dates are counted invalid, not normalized into another month',()=>{
  const records=['2024-02-30','2023-02-29','2024-04-31'].map((date,i)=>row(i,date,5,['tag']));
  const r=run(records)[0];assert.equal(r.diagnostics.invalidRecords,3);assert.equal(r.diagnostics.recordedDays,0);
});
