import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const source=readFileSync(new URL('../components/JournalComposer.tsx',import.meta.url),'utf8');
const gaugeSource=source.slice(source.indexOf('function Gauge('),source.indexOf('\ntype Props='));
const code=ts.transpileModule('export '+gaugeSource,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exports={};vm.runInNewContext(code,{exports,require});

test('journal gauge has a transparent ring joined to a round-ended rod at every rating',()=>{
 for(const value of [1,2,3,4,5,2.5]){
  const html=renderToStaticMarkup(React.createElement(exports.Gauge,{value,color:'#aabbcc'}));
  assert.match(html,/viewBox="0 0 40 40" aria-hidden="true"/);
  assert.ok(html.includes(`data-angle="${135+(value-1)/4*270}"`));
  assert.ok(html.includes(`stroke-dasharray="${(value-1)/4*270} 360"`));
  assert.match(html,/class="gauge-fill"[^>]*stroke="#aabbcc"/);
  assert.match(html,/<g class="gauge-needle"[^>]*fill="none" stroke="currentColor" stroke-width="2.8">/);
  assert.match(html,/<path d="M20 15.8V9.5" stroke-linecap="round"><\/path>/);
  assert.match(html,/<circle cx="20" cy="20" r="3.6"><\/circle>/);
  assert.doesNotMatch(html,/M20 10.5L22.4/);
 }
});
