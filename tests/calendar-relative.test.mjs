import test from 'node:test';import assert from 'node:assert/strict';
import {calendarPreferences,comparisonDates,relativeScale,relativeColor,relativePercentile} from '../lib/calendar-scoring.ts';
const score=(date,value,extra={})=>({date,score:value,rounded:Math.round(value),baselineOnly:false,observedCount:1,unscoredCount:0,elapsedHours:24,...extra});
test('decided defaults: relative coloring over the trailing 90 days',()=>{
 const prefs=calendarPreferences(null);
 assert.equal(prefs.colorMode,'relative');
 assert.equal(prefs.comparisonPeriod,'90days');
 assert.equal(prefs.colorSensitivity,1);
 const stored=calendarPreferences({colorMode:'absolute',comparisonPeriod:'30days',colorSensitivity:2});
 assert.equal(stored.colorMode,'absolute');
 assert.equal(stored.comparisonPeriod,'30days');
 assert.equal(stored.colorSensitivity,2);
 assert.equal(calendarPreferences({comparisonPeriod:'bogus'}).comparisonPeriod,'90days');
 assert.equal(calendarPreferences({colorSensitivity:3}).colorSensitivity,1);
});
test('comparison windows end at the shown month last visible day',()=>{
 const now=new Date('2026-03-15T12:00:00+09:00');
 const ninety=comparisonDates('2026-03','90days',now);
 assert.equal(ninety.length,90);
 assert.equal(ninety.at(-1),'2026-03-15');
 assert.equal(ninety[0],'2025-12-16');
 assert.equal(comparisonDates('2026-03','30days',now).length,30);
 assert.equal(comparisonDates('2026-03','month',now).length,15);
});
test('percentile colors separate clustered days that min-max would flatten',()=>{
 // Scores packed around 3 with one extreme low day. Min-max scaling would
 // spend the whole ramp on the outlier; percentiles spread the cluster.
 const days=[score('2026-03-01',1.2),...Array.from({length:10},(_,i)=>score(`2026-03-${String(i+2).padStart(2,'0')}`,2.9+i*0.02))];
 const scale=relativeScale(days,'automatic');
 assert.equal(scale.status,'ready');
 const colors=days.map(d=>relativeColor(d,'automatic',scale,1));
 assert.ok(colors.every(c=>c!==null));
 assert.ok(new Set(colors).size>=8,`distinct colors ${new Set(colors).size}`);
 // Neighbouring clustered days (0.02 apart) still get different colors.
 assert.notEqual(colors[1],colors[2]);
 const percentiles=days.map(d=>relativePercentile(d,'automatic',scale));
 assert.ok(percentiles[0]<0.1&&percentiles.at(-1)>0.9);
});
test('tied scores share one color; equal or single days yield no color',()=>{
 const tied=[score('2026-03-01',3),score('2026-03-02',3),score('2026-03-03',4),score('2026-03-04',2)];
 const scale=relativeScale(tied,'automatic');
 assert.equal(relativeColor(tied[0],'automatic',scale,1),relativeColor(tied[1],'automatic',scale,1));
 assert.notEqual(relativeColor(tied[2],'automatic',scale,1),relativeColor(tied[3],'automatic',scale,1));
 const equal=relativeScale([score('2026-03-01',3),score('2026-03-02',3)],'automatic');
 assert.equal(equal.status,'equal');
 assert.equal(relativeColor(score('2026-03-01',3),'automatic',equal,1),null);
 const single=relativeScale([score('2026-03-01',3)],'automatic');
 assert.equal(single.status,'insufficient');
 const baselineOnly=relativeScale([score('2026-03-01',3,{baselineOnly:true}),score('2026-03-02',4)],'automatic');
 assert.equal(baselineOnly.status,'insufficient');
});
test('sensitivity changes the ramp strength',()=>{
 const days=[score('2026-03-01',2),score('2026-03-02',3),score('2026-03-03',4)];
 const scale=relativeScale(days,'automatic');
 assert.notEqual(relativeColor(days[0],'automatic',scale,0.5),relativeColor(days[0],'automatic',scale,2));
});
