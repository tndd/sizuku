import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {ratingLabels} from '../lib/model.ts';

const require=createRequire(import.meta.url);
const code=ts.transpileModule(readFileSync(new URL('../components/EditorRatingSlider.tsx',import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function load(react=React,globals={}){const exports={};vm.runInNewContext(code,{exports,require:name=>name==='react'?react:name==='../lib/model'?{ratingLabels}:require(name),...globals});return exports;}
const colors=['#110000','#220000','#330000','#440000','#550000'];
const slider=load();

test('editor preserves solid accent and round thumb with one accessible integral control',()=>{
 for(let value=1;value<=5;value++){
  const html=renderToStaticMarkup(React.createElement(slider.default,{value,onChange:()=>{},colors}));
  assert.match(html,/class="editor-native-slider"/);assert.match(html,/class="editor-range-visual" aria-hidden="true"/);
  assert.ok(html.includes(`accent-color:${colors[value-1]}`));assert.ok(html.includes(`aria-valuetext="${ratingLabels[value-1]}"`));
  assert.match(html,/step="1"/);assert.equal((html.match(/type="range"/g)||[]).length,1);assert.ok(html.includes(`left:calc(11px + (100% - 22px) * ${(value-1)/4})`));assert.doesNotMatch(html,/mood-track|gradient/);
 }
});
const eventReact={useState:value=>[value,()=>{}],useRef:value=>({current:value}),useEffect:()=>{}};
function control(disabled=false){const values=[],tree=load(eventReact).default({value:3,onChange:value=>values.push(value),colors,disabled});return {input:tree.props.children[1].props,values};}
test('actual values update immediately as integers without waiting for animation',()=>{
 const {input,values}=control();for(const value of [1,5,0,6,2.5,NaN])input.onChange({currentTarget:{valueAsNumber:value}});assert.deepEqual(values,[1,5]);
 const busy=control(true);busy.input.onChange({currentTarget:{valueAsNumber:2}});assert.deepEqual(busy.values,[]);assert.equal(busy.input.disabled,true);
});

function animation(reduced=false){
 let state=3,effect,cleanup,sequence=0;const ref={current:3},frames=new Map();
 const react={useState:()=>[state,next=>{state=next;}],useRef:()=>ref,useEffect:fn=>{effect=fn;}};
 const hook=load(react,{matchMedia:()=>({matches:reduced}),requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence;},cancelAnimationFrame:id=>frames.delete(id)}).useAnimatedRating;
 const render=(target,enabled=true)=>{cleanup?.();const value=hook(target,enabled);cleanup=effect();return value;};
 const tick=now=>{for(const [id,fn] of [...frames]){frames.delete(id);fn(now);}};
 return {render,tick,frames,get state(){return state;},cleanup:()=>cleanup?.()};
}
test('animated rating eases from previous value and cancels pending frames on cleanup',()=>{
 const h=animation();h.render(5);h.tick(0);assert.equal(h.state,3);h.tick(90);assert.equal(h.state,4.75);h.tick(180);assert.equal(h.state,5);assert.equal(h.frames.size,0);
 h.render(1);h.tick(400);h.tick(490);assert.equal(h.state,1.5);h.cleanup();assert.equal(h.frames.size,0);
});
test('reduced motion applies target immediately and externally synchronized slider schedules no animation',()=>{
 const h=animation(true);h.render(1);assert.equal(h.state,1);assert.equal(h.frames.size,0);
 const external=animation();external.render(5,false);assert.equal(external.frames.size,0);
});


test('explicit painted track and circular thumb are 22px without composer gradient',()=>{const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');assert.match(css,/\.editor-native-slider \.editor-range-visual\{[^}]*height:22px/);assert.match(css,/\.editor-range-thumb\{[^}]*width:22px;height:22px;border-radius:50%/);assert.doesNotMatch(css,/editor-range-visual::/);});
