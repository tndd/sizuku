import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {analyzeTagAssociations} from '../lib/statistics/association.ts';
import {describeRecords} from '../lib/statistics/descriptive.ts';
import {analyzeFutureImpact} from '../lib/statistics/future-impact.ts';
import {formatTagChartValue,tagChartColorForTag,tagColorForTag,tagAccentTone,nearestTagAccentColor,NEUTRALIZED_ACCENT} from '../lib/tag-charts.ts';

// Exercise the actual TSX component without a browser or user records.
const require=createRequire(import.meta.url);
const {catalogFor}=require('../lib/model.ts');
const {lightRatingColors}=require('../lib/appearance.ts');
// TagControls is TSX like Statistics, so transpile it the same way and hand
// Statistics the real TagMark; its own imports resolve to the real modules.
const tagControlsModule={exports:{}};
new Function('require','module','exports',ts.transpileModule(readFileSync(new URL('../components/TagControls.tsx',import.meta.url),'utf8'),{
 compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText)(name=>name==='../lib/tags'?require('../lib/tags.ts'):name==='../lib/tag-charts'?{tagChartColorForTag,tagColorForTag,tagAccentTone,nearestTagAccentColor}:require(name),tagControlsModule,tagControlsModule.exports);
const {TagMark}=tagControlsModule.exports;
const compiled=ts.transpileModule(readFileSync(new URL('../components/Statistics.tsx',import.meta.url),'utf8'),{
 compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const module={exports:{}};
new Function('require','module','exports',compiled)(name=>name==='../lib/statistics/association'?{analyzeTagAssociations}:name==='../lib/statistics/descriptive'?{describeRecords}:name==='../lib/statistics/future-impact'?{analyzeFutureImpact}:name==='../lib/tag-charts'?{formatTagChartValue,tagChartColorForTag,tagColorForTag,NEUTRALIZED_ACCENT}:name==='../lib/tags'?require('../lib/tags.ts'):name==='../lib/model'?{catalogFor}:name==='../lib/appearance'?{lightRatingColors}:name==='./TagControls'?{TagMark}:require(name),module,module.exports);
const Statistics=module.exports.default;
const record={id:'00000000-0000-4000-8000-000000000001',at:'2026-10-21T00:00:00Z',rating:3,ratingExplicit:true,note:'synthetic',tags:[]};
const render=(records,tags)=>renderToStaticMarkup(React.createElement(Statistics,{archive:{format:'sizuku-v1',records,tags},demo:false}));

test('records without configured tags show a precise empty-analysis state, not blank diagnostics',()=>{
 const html=render([record],[]);
 assert.match(html,/比較するタグがありません/);
 assert.match(html,/stat-num">1<small>件<\/small>/);
 assert.match(html,/記録日数/);
 assert.doesNotMatch(html,/class="pill">日間|記録日／欠損日|まだ記録がありません|association-sort/);
});
test('no records remains distinct from no comparison tags',()=>{
 const html=render([],[]);
 assert.match(html,/まだ記録がありません/);
 assert.doesNotMatch(html,/比較するタグがありません/);
});
test('configured tag retains its unrecorded status and actual calendar diagnostics',()=>{
 const html=render([record],['散歩']);
 assert.match(html,/data-tag="散歩"/);
 assert.match(html,/このタグの記録がありません/);
 assert.match(html,/class="pill">1日間/);
});

test('one tagged record is useful without producing an advanced estimate',()=>{const html=render([{...record,tags:['服薬']}],['服薬']);assert.match(html,/data-descriptive-tag="服薬"/);assert.match(html,/stat-tag-n1">1</);assert.match(html,/数量合計 ・ 1件/);assert.match(html,/片側の記録がないため比較できません/);assert.match(html,/data-status="not_estimable"/);assert.doesNotMatch(html,/association-point/);});
test('calculation exception is explicit, not a fake zero or an uncaught render error',()=>{const html=render([record,{...record,rating:5}],['散歩']);assert.match(html,/role="alert"/);assert.match(html,/統計を計算できませんでした/);assert.doesNotMatch(html,/平均評価 0/);});

test('quantity totals display as integers in the summary while rating averages keep decimals',()=>{
 const tiny=render([{...record,tags:['水'],quantities:{'水':0.000001}}],['水']);assert.match(tiny,/stat-tag-n1">0</);
 const summed=render([{...record,tags:['水'],quantities:{'水':2.5}},{...record,id:'00000000-0000-4000-8000-000000000002',at:'2026-10-21T01:00:00Z',tags:['水'],quantities:{'水':0.4}}],['水']);
 assert.match(summed,/stat-tag-n1">3</);assert.match(summed,/平均 3\.0/);assert.doesNotMatch(summed,/単位なし/);
});
test('a small nonzero high-rating proportion is not printed as zero percent',()=>{const records=Array.from({length:1000},(_,i)=>({...record,id:String(i),rating:i===0?5:3}));const html=render(records,[]);assert.match(html,/評価4・5の割合/);assert.match(html,/stat-sub-v">0\.1%<\/div>/);});

test('statistics opens on the overview tab and lists the single and combo departments',()=>{
 const html=render([record],['散歩']);
 assert.match(html,/role="tablist"/);
 assert.match(html,/>オーバービュー</);assert.match(html,/>単体</);assert.match(html,/>複合</);
 assert.match(html,/aria-selected="true" class="on">オーバービュー</);
});

test('descriptive tag rows are ordered by record count, most first, not catalogue order',()=>{
 const mk=(suffix,tags)=>({...record,id:`00000000-0000-4000-8000-00000000000${suffix}`,tags});
 const html=render([mk(1,['少数']),mk(2,['多数']),mk(3,['多数']),mk(4,['多数'])],['少数','多数']);
 assert.ok(html.indexOf('data-descriptive-tag="多数"')<html.indexOf('data-descriptive-tag="少数"'));
});
