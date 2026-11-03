import test from 'node:test';import assert from 'node:assert/strict';
import {describeRecords} from '../lib/statistics/descriptive.ts';
import {analyzeTagAssociations} from '../lib/statistics/association.ts';

// 168 consecutive days, two records per day at 12:00 JST. Most ratings are
// the neutral 3. The swing tag's days carry one 5; the flat tag's days keep
// all 3s. A few untagged days carry a 4 so the daily outcome is not binary
// for a single tag only.
const start=Date.parse('2025-10-06T00:00:00Z');
const records=[];
for(let i=0;i<168;i++){
 const date=new Date(start+i*86400000).toISOString().slice(0,10),at=`${date}T03:00:00Z`;
 const swing=i%9===0,sprinkle=i%37===5,flat=i%11===3&&!swing&&!sprinkle;
 const ratings=swing?[5,3]:sprinkle?[4,3]:[3,3];
 ratings.forEach((rating,j)=>records.push({id:`r${i}-${j}`,at,rating,ratingExplicit:true,tags:[...(swing?['散歩']:[]),...(flat?['読書']:[])]}));
}
test('descriptive deviations are standardized against the trailing 90 days',()=>{
 const d=describeRecords(records,['散歩','読書'],'Asia/Tokyo',{referenceWindowDays:90});
 assert.equal(d.reference.windowDays,90);
 assert.equal(d.reference.anchorDay,'2026-03-22');
 assert.equal(d.reference.recordedDays,90);
 assert.ok(d.reference.sd!==null&&d.reference.sd>0);
 const swing=d.tags.find(t=>t.tag==='散歩'),flat=d.tags.find(t=>t.tag==='読書');
 assert.ok(swing.presentDeviationSd!==null&&swing.presentDeviationSd>=0.8,`swing deviation ${swing.presentDeviationSd}`);
 assert.ok(flat.presentDeviationSd!==null&&Math.abs(flat.presentDeviationSd)<=0.4,`flat deviation ${flat.presentDeviationSd}`);
 const all=describeRecords(records,['散歩'],'Asia/Tokyo');
 assert.equal(all.reference.windowDays,null);
 assert.equal(all.reference.recordedDays,168);
});
test('explicit-only summaries expose the neutral dilution',()=>{
 const mixed=describeRecords([
  {id:'a',at:'2026-10-21T03:00:00Z',rating:5,ratingExplicit:true,tags:['散歩']},
  {id:'b',at:'2026-10-21T04:00:00Z',rating:1,ratingExplicit:false,tags:['散歩']},
 ],['散歩'],'Asia/Tokyo');
 assert.equal(mixed.tags[0].present.count,2);
 assert.equal(mixed.tags[0].present.mean,4); // legacy row reads as 3
 assert.equal(mixed.tags[0].present.explicitCount,1);
 assert.equal(mixed.tags[0].present.explicitMean,5);
 const none=describeRecords([{id:'c',at:'2026-10-21T03:00:00Z',rating:2,ratingExplicit:false,tags:['散歩']}],['散歩'],'Asia/Tokyo');
 assert.equal(none.tags[0].present.explicitCount,0);
 assert.equal(none.tags[0].present.explicitMean,null);
});
test('association estimates gain a standardized value in SD units',()=>{
 const results=analyzeTagAssociations(records,['散歩','読書'],{timeZone:'Asia/Tokyo',referenceWindowDays:90,bootstrapSamples:200});
 const swing=results.find(r=>r.tag==='散歩'),flat=results.find(r=>r.tag==='読書');
 assert.equal(swing.diagnostics.referenceWindowDays,90);
 assert.equal(swing.diagnostics.referenceOutcomeDays,90);
 assert.ok(swing.diagnostics.outcomeSdPp!==null&&swing.diagnostics.outcomeSdPp>0);
 assert.ok(swing.estimatePp!==null&&swing.estimateSd!==null);
 assert.ok(Math.abs(swing.estimateSd)>=0.8,`swing standardized ${swing.estimateSd} from ${swing.estimatePp} pt`);
 assert.ok(flat.estimateSd!==null&&Math.abs(flat.estimateSd)<=0.5,`flat standardized ${flat.estimateSd}`);
 assert.ok(Math.abs(swing.estimateSd)>=3*Math.abs(flat.estimateSd),`swing ${swing.estimateSd} vs flat ${flat.estimateSd}`);
 const unwindowed=analyzeTagAssociations(records,['散歩'],{timeZone:'Asia/Tokyo',bootstrapSamples:200});
 assert.equal(unwindowed[0].diagnostics.referenceWindowDays,null);
 assert.equal(unwindowed[0].diagnostics.referenceOutcomeDays,168);
 assert.throws(()=>analyzeTagAssociations(records,['散歩'],{timeZone:'Asia/Tokyo',referenceWindowDays:0}));
});
