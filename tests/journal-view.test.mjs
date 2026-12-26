import test from 'node:test';
import assert from 'node:assert/strict';
import {ratingRange,rangeMark,sidebarGroups,dayLabel} from '../lib/journal-view.ts';
import {lightRatingColors} from '../lib/appearance.ts';
const row=(rating,ratingExplicit=true)=>({rating,ratingExplicit});
test('range counts every post and treats legacy unset flags as neutral 3',()=>{
 assert.deepEqual(ratingRange([row(3,false)]),{min:3,max:3,count:1});
 assert.deepEqual(ratingRange([row(3),row(3),row(1,false)]),{min:3,max:3,count:3});
 assert.equal(ratingRange([]),null);
 assert.deepEqual(ratingRange([row(1),row(5),row(5)]),{min:1,max:5,count:3});
});
test('range caps stay on the score positions and collapse to an 11px circle',()=>{
 for(let score=1;score<=5;score++){
  const mark=rangeMark(score,score,lightRatingColors);
  assert.equal(mark.height,11);assert.equal(mark.top+5.5,75-(score-3)*20);
  assert.equal(mark.background,lightRatingColors[score-1]);
 }
 const mark=rangeMark(1,5,lightRatingColors);
 assert.equal(mark.top+5.5,35);assert.equal(mark.top+mark.height-5.5,115);
 assert.match(mark.background,new RegExp(`${lightRatingColors[2]} 35\\.5px 55\\.5px`));
});
test('flat sidebar groups the Monday week once and excludes it from this month',()=>{
 const days=['2026-10-18','2026-10-20','2026-10-19','2026-10-01','2026-09-30','2025-12-31'];
 const grouped=sidebarGroups(days,'2026-10-20');
 assert.deepEqual(grouped.map(y=>y.label),['2026年10月','9月','2025年12月']);
 assert.deepEqual(grouped[0].groups.map(g=>[g.label,g.days]),[
  ['今週',['2026-10-20','2026-10-19']],['今月',['2026-10-18','2026-10-01']]
 ]);
 assert.deepEqual(grouped.flatMap(y=>y.days),[...days].sort().reverse());
 assert.equal(dayLabel('2026-10-20'),'20日');
});
test('month headings include the year at boundaries without repeating records',()=>{
 const days=['2026-01-01','2025-12-31','2025-12-28'];
 const years=sidebarGroups(days,'2026-01-01');
 assert.equal(years[0].groups[0].label,'今週');
 assert.equal(years[1].label,'2025年12月');assert.deepEqual(years[1].days,['2025-12-31','2025-12-28']);
 assert.equal(sidebarGroups(['2026-10-18'],'2026-10-18')[0].groups[0].label,'今週');
});
