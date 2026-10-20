import test from 'node:test';
import assert from 'node:assert/strict';
import {searchRecords,suggestedTags} from '../lib/journal-search.ts';
import {defaultCatalog} from '../lib/tags.ts';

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
