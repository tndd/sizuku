import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as chartsApi from '../lib/tag-charts.ts';
import * as tagsApi from '../lib/tags.ts';
const require=createRequire(import.meta.url),module={exports:{}};
const compiled=ts.transpileModule(readFileSync(new URL('../components/TagCharts.tsx',import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function('require','module','exports',compiled)(name=>name==='../lib/tag-charts'?chartsApi:name==='../lib/tags'?tagsApi:require(name),module,module.exports);
const render=(charts,ready=true)=>renderToStaticMarkup(React.createElement(module.exports.default,{charts,ready,onChange:()=>{},error:'',tags:['散歩','睡眠','仕事'],catalog:{tags:[]},days:['2026-10-21'],rowsFor:()=>[]}));
test('actual chart markup keeps add selection but removes each card selector and puts move before remove',()=>{
 const html=render([{tag:'散歩',metric:'entries'},{tag:'睡眠',metric:'quantity'}]);
 assert.equal((html.match(/<select/g)||[]).length,1);assert.match(html,/aria-label="グラフに追加するタグ"/);
 assert.match(html,/aria-label="散歩のグラフを編集"[^>]*aria-expanded="false"/);assert.match(html,/aria-label="睡眠のグラフを編集"/);
 assert.doesNotMatch(html,/のグラフを上へ|のグラフを下へ|のグラフを削除/);
 assert.doesNotMatch(html,/metric-options|の集計方法/);
 assert.match(html,/--tag-chart-color:#e0a80c/);assert.match(html,/--tag-chart-color:#63aed6/);assert.match(html,/class="tag-chart-color-dot"/);
 assert.doesNotMatch(html,/--tag-chart-height|のグラフの色|のグラフの高さ/);
});
test('zero cards retain add UI and loading state disables every reorder control',()=>{
 const empty=render([]);assert.doesNotMatch(empty,/<article/);assert.match(empty,/タグ別グラフはありません/);assert.match(empty,/aria-label="グラフに追加するタグ"/);
 const loading=render([{tag:'散歩',metric:'entries'},{tag:'睡眠',metric:'quantity'}],false);
 for(const tag of ['散歩','睡眠'])assert.match(loading,new RegExp(`aria-label="${tag}のグラフを編集"[^>]*disabled=""`));
});

test('actual component always renders quantity even with legacy count props; omitted quantity remains one',()=>{
 const rows={
  '2026-10-19':[{id:'missing',tags:['散歩'],rating:3,note:''},{id:'other',tags:['睡眠'],rating:3,note:''}],
  '2026-10-20':[{id:'a',tags:['散歩'],quantities:{散歩:2},rating:3,note:''},{id:'b',tags:['散歩'],quantities:{散歩:5},rating:3,note:''}],
  '2026-10-21':[{id:'c',tags:['散歩'],quantities:{散歩:0.5},rating:3,note:''}],
  '2026-10-22':[],
 };
 const props={charts:[{tag:'散歩',metric:'entries'}],ready:true,onChange:()=>{},error:'',tags:['散歩'],catalog:{tags:[{name:'散歩',unit:'km'}]},days:Object.keys(rows),rowsFor:day=>rows[day]};
 const html=renderToStaticMarkup(React.createElement(module.exports.default,props));
 assert.match(html,/2026-10-19: 1/);assert.match(html,/2026-10-20: 7/);assert.match(html,/2026-10-21: 1/);assert.match(html,/2026-10-22: 記録なし/);
 assert.doesNotMatch(html,/class="chart-count"[^>]*>0\.5</);assert.doesNotMatch(html,/title="0\.5"/);assert.doesNotMatch(html,/class="chart-count"[^>]*>1</);
 assert.doesNotMatch(html,/class="tag-chart-unit"/);assert.match(html,/title="7"/);assert.doesNotMatch(html,/km/);assert.match(html,/数量合計/);assert.doesNotMatch(html,/metric-options|記録回数|の集計方法/);
});

test('common date range is rendered once above cards and no help block is rendered',()=>{
 const html=render([{tag:'散歩',metric:'quantity'},{tag:'睡眠',metric:'quantity'}]);
 assert.equal((html.match(/tag-charts-period/g)||[]).length,1);
 assert.ok(html.indexOf('tag-charts-period')<html.indexOf('<article'));
 assert.doesNotMatch(html,/tag-chart-period/);
 assert.doesNotMatch(html,/tag-charts-help|グラフの説明|数量未指定のタグは1/);
 assert.equal((html.match(/class="chart-date"/g)||[]).length,1);
});
