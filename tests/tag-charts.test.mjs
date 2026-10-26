import test from 'node:test';
import assert from 'node:assert/strict';
import {readTagCharts,renameChartTag,moveTagChart,tagChartDays,formatTagChartValue,tagChartColorForTag,tagColorForTag,nearestTagAccentColor,neutralizeAccent,tagAccentTone,NEUTRALIZED_ACCENT,TAG_CHART_COLORS} from '../lib/tag-charts.ts';
import {TAG_ACCENT_COLORS} from '../lib/tags.ts';
import {dateOf,localDateOf} from '../lib/model.ts';
const row=(id,at,tags,quantities)=>({id,at,tags,quantities,note:'',rating:3});
test('chart preferences preserve zero cards and default quantity; malformed/duplicate values are safe',()=>{
 assert.deepEqual(readTagCharts(null),[]);assert.deepEqual(readTagCharts('[]'),[]);assert.deepEqual(readTagCharts('{'),[]);
 assert.deepEqual(readTagCharts(JSON.stringify([{tag:'散歩'},{tag:'散歩',metric:'entries'},null,{tag:''},{tag:'睡眠',metric:'quantity'}])),[{tag:'散歩',metric:'quantity'},{tag:'睡眠',metric:'quantity'}]);
 const cards=[{tag:'散歩',metric:'quantity'},{tag:'睡眠',metric:'quantity'}];
 assert.deepEqual(readTagCharts(JSON.stringify(cards)),cards);
 assert.deepEqual(renameChartTag(cards,'散歩','朝の散歩'),[{tag:'朝の散歩',metric:'quantity'},cards[1]]);assert.equal(cards[0].tag,'散歩');
});
test('counts and quantities differ; missing quantity counts as one and zero differs from no records',()=>{
 const days=['2026-10-19','2026-10-20','2026-10-21'];
 const records=[row('1','2026-10-19T03:00:00Z',['散歩'],{散歩:2.5}),row('2','2026-10-19T04:00:00Z',['散歩'],{}),row('3','2026-10-20T03:00:00Z',['睡眠'],{})];
 const rowsFor=day=>records.filter(record=>dateOf(record)===day);
 assert.deepEqual(tagChartDays(days,rowsFor,'散歩','quantity').map(x=>[x.value,x.hasRecords]),[[3.5,true],[0,true],[0,false]]);
 assert.deepEqual(tagChartDays(days,rowsFor,'散歩','entries').map(x=>x.value),[2,0,0]);
 assert.deepEqual(tagChartDays(days,rowsFor,'睡眠','entries').map(x=>x.value),[0,1,0]);
});
test('tag charts use supplied display-day boundaries, including UTC midnight crossing',()=>{
 const record=row('1','2026-10-20T16:00:00Z',['散歩'],{散歩:4});
 const days=['2026-10-20','2026-10-21'];
 for(const dayOf of [dateOf,localDateOf]){
  const values=tagChartDays(days,day=>dayOf(record)===day?[record]:[],'散歩','quantity');
  assert.equal(values.find(v=>v.day===dayOf(record)).value,4);
  assert.equal(values.reduce((n,v)=>n+v.value,0),4);
 }
 assert.equal(dateOf(record),'2026-10-21');
});

test('displayed values are integers: fractions round and float noise never leaks',()=>{
 assert.equal(formatTagChartValue(0),'0');assert.equal(formatTagChartValue(1000.5),'1,001');
 assert.equal(formatTagChartValue(2.5),'3');assert.equal(formatTagChartValue(0.4),'0');
 assert.equal(formatTagChartValue(0.1+0.2),'0');assert.equal(formatTagChartValue(1e-7),'0');assert.equal(formatTagChartValue(1e-300),'0');
});

test('reordering keeps card identity and metric, is immutable, and survives preference reload',()=>{
 const cards=[{tag:'散歩',metric:'quantity'},{tag:'睡眠',metric:'quantity'},{tag:'仕事',metric:'quantity'}];
 const moved=moveTagChart(cards,1,-1);
 assert.deepEqual(moved,[cards[1],cards[0],cards[2]]);assert.equal(cards[0].tag,'散歩');
 assert.deepEqual(readTagCharts(JSON.stringify(moved)),moved);
 assert.deepEqual(moveTagChart(moved,0,1),cards);
 for(const index of [-1,3,0.5,NaN])assert.equal(moveTagChart(cards,index,1),cards);
 assert.equal(moveTagChart(cards,0,-1),cards);assert.equal(moveTagChart(cards,2,1),cards);
 assert.deepEqual(moveTagChart([],0,1),[]);
});

test('legacy entry-count preferences normalize to quantity without losing order or zero-card choice',()=>{
 const legacy=[{tag:'睡眠',metric:'entries'},{tag:'散歩',metric:'count'}];
 assert.deepEqual(readTagCharts(JSON.stringify(legacy)),[{tag:'睡眠',metric:'quantity'},{tag:'散歩',metric:'quantity'}]);
 assert.deepEqual(readTagCharts('[]'),[]);
});

test('compact presentation preferences preserve legacy cards and ignore stored color and height',async()=>{
 const {tagChartColor,tagChartColorForTag,compactTagChartValue}=await import('../lib/tag-charts.ts');
 const original=[{tag:'散歩',metric:'quantity',color:'#78a99a',height:96},{tag:'睡眠',metric:'quantity'}];
 assert.deepEqual(readTagCharts(JSON.stringify(original)),[{tag:'散歩',metric:'quantity'},{tag:'睡眠',metric:'quantity'}]);
 assert.deepEqual(readTagCharts(JSON.stringify([{tag:'散歩',color:'url(evil)',height:999}])),[{tag:'散歩',metric:'quantity'}]);
 assert.match(tagChartColor(original[1]),/^#[0-9a-f]{6}$/);assert.equal(tagChartColor(original[1]),tagChartColor(original[1]));
 assert.equal(tagChartColor(original[0]),tagChartColorForTag('散歩'));assert.equal(tagChartColor(original[0]),'#e0a80c');
 assert.deepEqual(renameChartTag(original,'散歩','朝の散歩'),[{tag:'朝の散歩',metric:'quantity'},{tag:'睡眠',metric:'quantity'}]);
 assert.equal(compactTagChartValue(3.5),'4');assert.equal(compactTagChartValue(12.5),'13');assert.equal(compactTagChartValue(1000.5),'1001');assert.equal(compactTagChartValue(10000),'10k');assert.equal(compactTagChartValue(1e-7),'0');assert.equal(compactTagChartValue(1e-300),'0');
});
test('extreme accents are neutralized to light gray only at drawing time',()=>{
 assert.equal(neutralizeAccent('#000000'),NEUTRALIZED_ACCENT);
 assert.equal(neutralizeAccent('#101010'),NEUTRALIZED_ACCENT);
 assert.equal(neutralizeAccent('#ffffff'),NEUTRALIZED_ACCENT);
 assert.equal(neutralizeAccent('#f8f8f8'),NEUTRALIZED_ACCENT);
 assert.equal(NEUTRALIZED_ACCENT,'#c0c0c0');
 // Every current palette color is a mid tone and passes through unchanged,
 // so existing tags keep exactly the accent they have today.
 for(const color of TAG_CHART_COLORS)assert.equal(neutralizeAccent(color),color);
 // The neutral gray itself is a mid tone and never re-triggers the rule.
 assert.equal(neutralizeAccent(NEUTRALIZED_ACCENT),NEUTRALIZED_ACCENT);
 // The tone a mark paints with is always the (possibly neutralized) chart color.
 for(const tag of ['散歩','睡眠','仕事','黒','白'])assert.equal(tagAccentTone(undefined,tag),neutralizeAccent(tagChartColorForTag(tag)));
 // Neutralization applies to the resolved effective color, so a saved
 // color picked in the tag editor is grayed the same way when extreme,
 // and a saved mid tone passes through untouched.
 assert.equal(tagAccentTone({tags:[{name:'黒',color:'#101010'}]},'黒'),NEUTRALIZED_ACCENT);
 assert.equal(tagAccentTone({tags:[{name:'白',color:'#f8f8f8'}]},'白'),NEUTRALIZED_ACCENT);
 assert.equal(tagAccentTone({tags:[{name:'散歩',color:'#78a99a'}]},'散歩'),'#2e9e77');
});
test('off-palette colors resolve to the nearest unified palette color at resolution time',()=>{
 // Every palette color is its own nearest color and passes through unchanged.
 for(const {id} of TAG_ACCENT_COLORS)assert.equal(nearestTagAccentColor(id),id);
 // The legacy colors (the six automatic chart colors and the two saved
 // achromatic tones) map to the palette color nearest by CIEDE2000.
 const nearest={'#78a99a':'#2e9e77','#8da7cb':'#63aed6','#b49ac3':'#de5f92','#d0a174':'#dd7f24','#b59c6b':'#e0a80c','#bf8f99':'#de5f92','#87908b':'#7d8a83','#b5b5b5':'#7d8a83'};
 for(const [legacy,mapped] of Object.entries(nearest))assert.equal(nearestTagAccentColor(legacy),mapped);
 // A saved legacy color resolves through tagColorForTag, and resolving
 // never rewrites the stored value.
 const catalog={tags:[{name:'散歩',color:'#b59c6b'}]};
 assert.equal(tagColorForTag(catalog,'散歩'),'#e0a80c');
 assert.equal(catalog.tags[0].color,'#b59c6b');
 // The effective color of any tag is always one of the ten palette colors.
 for(const tag of ['散歩','睡眠','仕事','食事','読書','休憩','服薬','日常','頭痛','新しいタグ'])assert.ok(TAG_ACCENT_COLORS.some(c=>c.id===tagColorForTag(undefined,tag)));
});
