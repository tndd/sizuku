import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as geometry from '../lib/journal-scroll.ts';
import * as modalGeometry from '../lib/tag-modal-layout.ts';

// Execute the actual hook against a bounded DOM layout stub. This controls event
// ordering but is not a browser/native-keyboard test.
function mount(sourcePath=new URL('../components/useJournalScroll.ts',import.meta.url)){
 const win=Object.assign(new EventTarget(),{innerWidth:390,innerHeight:844,scrollY:0,contentExtra:0});
 const style={paddingBottom:'0px',minHeight:'0px',removeProperty(){}};
 const lastBottom=()=>2708+(win.innerWidth>=600?10:0)+win.contentExtra; // actual CSS main padding-top: 8px -> 18px
 const root={get scrollHeight(){return lastBottom()+parseFloat(style.paddingBottom);}};
 const composer={getBoundingClientRect:()=>({top:win.innerHeight-100})};
 const anchor={isConnected:true,dataset:{recordId:'reading-anchor'},getBoundingClientRect:()=>({top:1000-win.scrollY,bottom:1044-win.scrollY})};
 const chat={style,closest:()=>({}),getBoundingClientRect:()=>({top:60-win.scrollY}),querySelectorAll:()=>[anchor]};
 const document={documentElement:root,querySelector:s=>s==='.chat'?chat:s==='header'?{getBoundingClientRect:()=>({bottom:60})}:composer};
 const frames=new Map();let sequence=0,cleanup;
 win.scrollTo=({top})=>{win.scrollY=Math.min(Math.max(0,top),root.scrollHeight-win.innerHeight);};
 const exports={};
 const code=ts.transpileModule(fs.readFileSync(sourcePath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const context={exports,window:win,document,getComputedStyle:()=>style,requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence;},cancelAnimationFrame:id=>frames.delete(id),ResizeObserver:class{observe(){}disconnect(){}},MutationObserver:class{observe(){}disconnect(){}},require:name=>name==='react'?{useRef:value=>({current:value}),useEffect:fn=>{cleanup=fn();}}:name.endsWith('tag-modal-layout')?modalGeometry:geometry};
 vm.runInNewContext(code,context);const control=exports.useJournalScroll(true,'ready',30);
 const flush=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn();}};
 const dispatch=type=>win.dispatchEvent(new Event(type));
 const gap=()=>composer.getBoundingClientRect().top-(lastBottom()-win.scrollY);
 flush();
 return {win,style,control,flush,dispatch,gap,cleanup};
}

test('orientation scroll before resize keeps a pinned journal at its start',()=>{
 const h=mount();assert.equal(h.win.scrollY,0);
 h.win.innerWidth=844;h.win.innerHeight=390;
 h.dispatch('scroll'); // Browser scroll notification can precede the resize RAF.
 h.dispatch('resize');h.flush();assert.equal(h.win.scrollY,0);
 h.cleanup();
});
test('orientation resize before scroll has the same result',()=>{
 const h=mount();h.win.innerWidth=844;h.win.innerHeight=390;
 h.dispatch('resize');h.flush();h.dispatch('scroll');assert.equal(h.win.scrollY,0);h.cleanup();
});
test('genuine reader scroll remains unpinned through orientation',()=>{
 const h=mount();h.win.scrollY=400;h.dispatch('scroll');
 h.win.innerWidth=844;h.win.innerHeight=390;h.dispatch('scroll');h.dispatch('resize');h.flush();
 assert.equal(h.win.scrollY,854); // only composer movement, not a jump to document end
 h.cleanup();
});
test('width-only breakpoint reflow also keeps a pinned journal at its start',()=>{
 const h=mount();h.win.innerWidth=844;h.dispatch('scroll');h.dispatch('resize');h.flush();assert.equal(h.win.scrollY,0);h.cleanup();
});

test('content-only reflow does not prevent genuine reader scrolling from unpinning',()=>{
 const h=mount();h.win.contentExtra=200;
 h.win.scrollY=400;h.dispatch('scroll');
 h.win.innerWidth=844;h.win.innerHeight=390;h.dispatch('scroll');h.dispatch('resize');h.flush();
 assert.equal(h.win.scrollY,854);h.cleanup();
});

test('modal hold preserves reader anchor, grows space and resumes without reinitializing',()=>{
 const h=mount();h.win.scrollY=400;h.dispatch('scroll');
 const padding=parseFloat(h.style.paddingBottom),minimum=parseFloat(h.style.minHeight);
 h.control.current.hold();h.flush();h.win.innerHeight+=300;h.dispatch('resize');h.flush();
 assert.equal(h.win.scrollY,400);assert.equal(parseFloat(h.style.paddingBottom),padding+300);assert.equal(parseFloat(h.style.minHeight),minimum+300);
 // A native viewport/focus scroll is corrected to the held record anchor.
 h.win.scrollY=250;h.dispatch('scroll');h.flush();assert.equal(h.win.scrollY,400);
 h.control.current.release();h.flush();assert.equal(h.win.scrollY,400);assert.equal(parseFloat(h.style.paddingBottom),padding);
 h.dispatch('sizuku:composer-position');h.flush();assert.equal(h.win.scrollY,400);
 h.cleanup();assert.equal(h.control.current,null);
});
