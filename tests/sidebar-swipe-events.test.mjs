import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as swipe from '../lib/sidebar-swipe.ts';

// Execute the real hook with controlled DOM events. This is not an OS touch test.
function mount({blocked=false}={}) {
 const listeners=new Map(), media=new EventTarget();media.matches=true;
 let cleanup,opened=0,dialog=false,selection='';
 class Element {
  constructor(kind='div',parentElement=null){this.kind=kind;this.parentElement=parentElement;this.scrollWidth=100;this.clientWidth=100;this.overflowX='visible';}
  closest(selector){return selector.split(',').includes(this.kind)?this:this.parentElement?.closest(selector)??null;}
 }
 const document={documentElement:new Element('html'),querySelector:()=>dialog?{}:null,
  addEventListener:(name,fn,options)=>listeners.set(name,{fn,options}),
  removeEventListener:(name,fn,capture)=>{assert.equal(listeners.get(name)?.fn,fn);assert.equal(capture,true);listeners.delete(name);}};
 const window=Object.assign(new EventTarget(),{matchMedia:()=>media,getSelection:()=>({toString:()=>selection})});
 const exports={};
 const source=fs.readFileSync(new URL('../components/useSidebarSwipe.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,document,window,Element,getComputedStyle:node=>node,require:name=>name==='react'?{useEffect:fn=>{cleanup=fn();}}:swipe});
 exports.useSidebarSwipe(blocked,()=>opened++);
 const fire=(name,target,x,y=100,at=0,{count=1,cancelable=true}={})=>{
  const touch={identifier:1,clientX:x,clientY:y};
  const event={target,timeStamp:at,cancelable,defaultPrevented:false,touches:name==='touchend'?[]:Array(count).fill(touch),changedTouches:[touch],preventDefault(){this.defaultPrevented=true;}};
  listeners.get(name)?.fn(event);return event;
 };
 const gesture=(target,{dx=80,dy=2,at=300}={})=>{const start=fire('touchstart',target,80);const move=fire('touchmove',target,110,100+dy,100);const end=fire('touchend',target,80+dx,100+dy,at);return {start,move,end};};
 return {Element,listeners,media,window,fire,gesture,cleanup:()=>cleanup?.(),opened:()=>opened,setDialog:v=>dialog=v,setSelection:v=>selection=v};
}

for(const kind of ['div','p','button','a','summary','[role="button"]'])test(`right swipe over ${kind} opens and consumes only its end`,()=>{
 const h=mount();const el=new h.Element('span',new h.Element(kind));
 const events=h.gesture(el);assert.equal(h.opened(),1);
 assert.equal(events.start.defaultPrevented,false);assert.equal(events.move.defaultPrevented,false);assert.equal(events.end.defaultPrevented,true);h.cleanup();
});
test('capture listeners observe descendants without cancelling their initial gestures',()=>{
 const h=mount();for(const name of ['touchstart','touchmove','touchend','touchcancel'])assert.equal(h.listeners.get(name).options.capture,true);
 assert.equal(h.listeners.get('touchstart').options.passive,true);assert.equal(h.listeners.get('touchmove').options.passive,true);assert.equal(h.listeners.get('touchend').options.passive,false);h.cleanup();assert.equal(h.listeners.size,0);
});
test('button taps, short motion, vertical scroll, left swipe and long press keep activation',()=>{
 const h=mount();const el=new h.Element('button');
 for(const options of [{dx:0,dy:0},{dx:63},{dy:40},{dx:-80},{at:701}])assert.equal(h.gesture(el,options).end.defaultPrevented,false);
 assert.equal(h.opened(),0);h.cleanup();
});
test('editing, native controls, dialogs and explicit opt-outs remain reserved',()=>{
 const h=mount();for(const kind of ['input','textarea','select','label','[contenteditable]:not([contenteditable="false"])','[role="slider"]','[role="dialog"]','dialog','[data-no-sidebar-swipe]']){
  assert.equal(h.gesture(new h.Element('span',new h.Element(kind))).end.defaultPrevented,false);
 }assert.equal(h.opened(),0);h.cleanup();
});
test('horizontal overflow ancestor, selection, modal and desktop remain blocked',()=>{
 const h=mount(),rail=new h.Element();rail.scrollWidth=300;rail.overflowX='auto';h.gesture(new h.Element('button',rail));
 const el=new h.Element('button');h.setSelection('selected');h.gesture(el);h.setSelection('');h.setDialog(true);h.gesture(el);h.setDialog(false);h.media.matches=false;h.gesture(el);
 assert.equal(h.opened(),0);h.cleanup();
});
test('multitouch, cancel and focus loss invalidate the gesture',()=>{
 const h=mount(),el=new h.Element('button');
 for(const invalidate of [()=>h.fire('touchmove',el,110,100,100,{count:2}),()=>h.fire('touchcancel',el,110),()=>h.window.dispatchEvent(new Event('blur'))]){
  h.fire('touchstart',el,80);invalidate();assert.equal(h.fire('touchend',el,160,100,300).defaultPrevented,false);
 }assert.equal(h.opened(),0);h.cleanup();
});
test('blocked hook installs no listeners',()=>{const h=mount({blocked:true});assert.equal(h.listeners.size,0);h.cleanup();});
