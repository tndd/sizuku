import test from 'node:test';
import assert from 'node:assert/strict';
import {searchRecords,suggestedTags} from '../lib/journal-search.ts';
import {defaultCatalog} from '../lib/tags.ts';
import {visibleRecordWindow} from '../lib/journal-view.ts';

test('search combines exact tag selection with normalized note text without rewriting observations',()=>{
 const records=[{id:'a',at:'2026-10-19T10:00:00Z',note:'Ｃａｆｅで休憩',tags:['散歩'],quantities:{散歩:2.5}},
  {id:'b',at:'2026-10-20T10:00:00Z',note:'cafeで読書',tags:['読書']},
  {id:'c',at:'2026-10-20T11:00:00Z',note:'',tags:['散歩']}];
 const original=structuredClone(records);
 assert.deepEqual(searchRecords(records,' CAFE ').map(r=>r.id),['b','a']);
 assert.deepEqual(searchRecords(records,'cafe','散歩').map(r=>r.id),['a']);
 assert.deepEqual(searchRecords(records,'','散歩').map(r=>r.id),['c','a']);
 assert.deepEqual(searchRecords(records,'','散'),[]);
 assert.deepEqual(records,original);
});
test('tag suggestions exclude hidden and already selected tags',()=>{
 const catalog=defaultCatalog();catalog.tags.push({name:'散歩メモ',group:'未分類',archived:true,quantified:false,unit:''});
 assert.deepEqual(suggestedTags(catalog,'散').map(t=>t.name),['散歩']);
 assert.deepEqual(suggestedTags(catalog,'散','散歩'),[]);
 assert.deepEqual(suggestedTags(catalog,''),[]);
});

test('opening a search result keeps a bounded window containing the target, including old records in a busy day',()=>{
 const records=Array.from({length:201},(_,i)=>({id:String(i)}));
 for(const id of ['0','99','200']){const window=visibleRecordWindow(records,100,id);assert.equal(window.length,100);assert.ok(window.some(r=>r.id===id));}
 assert.equal(visibleRecordWindow(records,100)[0].id,'101');
 assert.equal(visibleRecordWindow(records,100,'missing')[0].id,'101');
 assert.deepEqual(visibleRecordWindow(records.slice(0,2),100,'0'),records.slice(0,2));
});
