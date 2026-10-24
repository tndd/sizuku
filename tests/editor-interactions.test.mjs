import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {ratingLabels,recordRating} from '../lib/model.ts';
const require=createRequire(import.meta.url);
const nodes=tree=>!tree||typeof tree!=='object'?[]:[tree,...React.Children.toArray(tree.props?.children).flatMap(nodes)];
function harness(file,props){
 const slots=[],effects=[];let cursor=0,mounted=false,tree;
 const hooks={...React,useId:()=>`test-${cursor++}`,useRef:value=>{const i=cursor++;return slots[i]??(slots[i]={current:value});},useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return [slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];},useEffect:fn=>{cursor++;if(!mounted)effects.push(fn);}};
 const module={exports:{}};const code=ts.transpileModule(readFileSync(new URL(`../components/${file}.tsx`,import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>name==='react'?hooks:name==='../lib/model'?{ratingLabels,recordRating}:name==='./TagControls'?{TagMark:()=>null,quantityOf:()=>1,TagPicker:()=>null}:name==='./JournalComposer'?{Gauge:()=>null,useAnimatedRating:value=>value,blend:()=>'#888888'}:require(name),module,module.exports);
 const render=()=>{cursor=0;tree=module.exports.default(props);return tree;};render();
 const cleanup=[];for(const node of nodes(tree))if(node.props?.ref)node.props.ref.current={showModal(){},close(){},blur(){},getBoundingClientRect(){return {left:100,right:374,top:150,bottom:194};}};
 effects.forEach(fn=>cleanup.push(fn()));mounted=true;
 return {render,find:predicate=>nodes(tree).find(predicate),dispose:()=>cleanup.forEach(fn=>fn?.())};
}
const record={id:'00000000-0000-4000-8000-000000000081',at:'2026-10-21T00:00:00Z',note:'合成本文',rating:3,ratingExplicit:true,tags:[]};
const entryProps={record,catalog:{tags:[]},bubbleColors:Array(5).fill('#eeeeee'),colors:Array(5).fill('#888888'),onEdit:()=>{}};
const pointer=(x=0,y=0,target={closest:()=>null})=>({button:0,isPrimary:true,clientX:x,clientY:y,target});
test('tap reveals for one second, repeated tap renews, focus protects action and cleanup clears timer',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:0});globalThis.window=Object.assign(new EventTarget(),{getSelection:()=>({toString:()=>''}),visualViewport:{offsetLeft:0,offsetTop:0,width:390,height:844}});globalThis.document={activeElement:null};
 const h=harness('JournalEntry',entryProps),button=()=>h.find(n=>n.type==='button'&&n.props['aria-label']==='この記録を編集'),bubble=()=>h.find(n=>n.props?.className==='bubble');
 const tap=()=>{bubble().props.onPointerDown(pointer());bubble().props.onPointerUp(pointer());h.render();};
 assert.equal(button().props.className,'entry-edit');tap();assert.match(button().props.className,/is-revealed/);
 t.mock.timers.tick(900);tap();t.mock.timers.tick(999);h.render();assert.match(button().props.className,/is-revealed/);t.mock.timers.tick(1);h.render();assert.equal(button().props.className,'entry-edit');
 button().props.onFocus();document.activeElement=button().props.ref.current;t.mock.timers.tick(2000);h.render();assert.match(button().props.className,/is-revealed/);
 document.activeElement=null;button().props.onBlur();t.mock.timers.tick(1000);h.render();assert.equal(button().props.className,'entry-edit');
 tap();h.dispose();t.mock.timers.tick(2000);h.render();assert.match(button().props.className,/is-revealed/); // no timer mutates state after disposal
});
test('swipe, long press, selection and embedded controls do not reveal or open editor',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:0});globalThis.window=Object.assign(new EventTarget(),{getSelection:()=>({toString:()=>''}),visualViewport:{offsetLeft:0,offsetTop:0,width:390,height:844}});globalThis.document={activeElement:null};let opened=0;
 const h=harness('JournalEntry',{...entryProps,onEdit:()=>opened++}),bubble=h.find(n=>n.props?.className==='bubble');
 bubble.props.onPointerDown(pointer());bubble.props.onPointerMove(pointer(20));bubble.props.onPointerUp(pointer(20));
 bubble.props.onPointerDown(pointer());t.mock.timers.tick(600);bubble.props.onPointerUp(pointer());
 window.getSelection=()=>({toString:()=> '選択中'});bubble.props.onPointerDown(pointer());bubble.props.onPointerUp(pointer());
 window.getSelection=()=>({toString:()=>''});bubble.props.onPointerDown(pointer(0,0,{closest:()=>({})}));bubble.props.onPointerUp(pointer());h.render();
 assert.equal(h.find(n=>n.props?.['aria-label']==='この記録を編集').props.className,'entry-edit');assert.equal(opened,0);h.dispose();
});
test('tag tap reveals the edit button like a bubble tap, and does nothing without onEdit',t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:0});globalThis.window=Object.assign(new EventTarget(),{getSelection:()=>({toString:()=>''}),visualViewport:{offsetLeft:0,offsetTop:0,width:390,height:844}});globalThis.document={activeElement:null};
 const tagged={...record,tags:['散歩']};
 const h=harness('JournalEntry',{...entryProps,record:tagged});
 const editButton=()=>h.find(n=>n.type==='button'&&n.props['aria-label']==='この記録を編集');
 const tagButton=()=>h.find(n=>n.type==='button'&&n.props['aria-label']!=='この記録を編集');
 assert.equal(tagButton().props['aria-label'],undefined);
 assert.equal(editButton().props.className,'entry-edit');
 tagButton().props.onClick();h.render();
 assert.match(editButton().props.className,/is-revealed/);
 h.dispose();
 const plain=harness('JournalEntry',{record:tagged,catalog:{tags:[]},bubbleColors:entryProps.bubbleColors,colors:entryProps.colors});
 assert.equal(plain.find(n=>n.props?.['aria-label']==='この記録を編集'),undefined);
 plain.find(n=>n.type==='button').props.onClick();plain.dispose();
});
const editorProps={record,catalog:{tags:[]},usage:{},colors:Array(5).fill('#888888'),onSave:async()=>{},onDelete:async()=>{},onClose:()=>{}};
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
test('editor close/Escape discard locally, delete confirmation cancel preserves draft',async()=>{
 let closes=0,deletes=0;globalThis.window={confirm:()=>false};
 const h=harness('JournalEditor',{...editorProps,onClose:()=>closes++,onDelete:async()=>deletes++});
 h.find(n=>n.type==='textarea').props.onChange({target:{value:'未保存の合成本文'}});h.render();
 assert.equal(h.find(n=>n.type==='button'&&n.props.children==='キャンセル'),undefined);
 h.find(n=>n.props?.className==='editor-delete').props.onClick();await flush();h.render();assert.equal(deletes,0);assert.equal(h.find(n=>n.type==='textarea').props.value,'未保存の合成本文');
 h.find(n=>n.props?.['aria-label']==='編集を閉じる').props.onClick();h.find(n=>n.type==='dialog').props.onCancel({preventDefault(){}});assert.equal(closes,2);h.dispose();
});
test('delete locks out duplicate deletion/save/close, failure preserves draft and can retry',async()=>{
 let deletes=0,saves=0,closes=0,reject;globalThis.window={confirm:()=>true};
 const h=harness('JournalEditor',{...editorProps,onDelete:()=>{deletes++;return new Promise((_,r)=>{reject=r;});},onSave:async()=>saves++,onClose:()=>closes++});
 h.find(n=>n.type==='textarea').props.onChange({target:{value:'保持する本文'}});h.render();
 const remove=h.find(n=>n.props?.className==='editor-delete').props.onClick;remove();remove();h.find(n=>n.type==='form').props.onSubmit({preventDefault(){}});h.find(n=>n.props?.['aria-label']==='編集を閉じる').props.onClick();h.find(n=>n.type==='dialog').props.onCancel({preventDefault(){}});h.render();
 assert.equal(deletes,1);assert.equal(saves,0);assert.equal(closes,0);assert.equal(h.find(n=>n.type==='textarea').props.disabled,true);
 reject(Error('合成保存失敗'));await flush();h.render();assert.equal(h.find(n=>n.type==='textarea').props.value,'保持する本文');assert.equal(h.find(n=>n.props?.role==='alert').props.children,'合成保存失敗');assert.equal(h.find(n=>n.type==='textarea').props.disabled,false);h.dispose();
});
test('save failure preserves draft and duplicate submit never invokes the save twice',async()=>{
 let saves=0,reject;const h=harness('JournalEditor',{...editorProps,onSave:()=>{saves++;return new Promise((_,r)=>{reject=r;});}});
 h.find(n=>n.type==='textarea').props.onChange({target:{value:'保存失敗後も保持'}});h.render();const submit=h.find(n=>n.type==='form').props.onSubmit;submit({preventDefault(){}});submit({preventDefault(){}});assert.equal(saves,1);reject(Error('合成失敗'));await flush();h.render();assert.equal(h.find(n=>n.type==='textarea').props.value,'保存失敗後も保持');assert.equal(h.find(n=>n.type==='textarea').props.disabled,false);h.dispose();
});
