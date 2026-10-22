import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestTags,normalizeTagQuery,tagSuggestions,consumeTagSuggestion,stepSuggestionQuantity} from '../lib/tag-suggestions.ts';
const catalog={tags:['散歩','朝の散歩','読書','Coffee','コーヒー'].map(name=>({name,archived:false}))};
test('matches literal mentions, prefix and substring without changing input',()=>{
 assert.deepEqual(suggestTags('散',catalog,[]),['散歩','朝の散歩']);
 assert.deepEqual(suggestTags('今日は散歩した',catalog,[]),['散歩']);
 assert.deepEqual(suggestTags('朝の散歩',catalog,[]),['朝の散歩','散歩']);
 assert.deepEqual(suggestTags('abc',catalog,[]),[]);
});
test('normalizes width and case while preserving canonical names',()=>{
 assert.equal(normalizeTagQuery(' ＣＯＦＦＥＥ '),'coffee');
 assert.deepEqual(suggestTags('ＣＯＦ',catalog,[]),['Coffee']);
 assert.deepEqual(suggestTags('ｺｰﾋｰ',catalog,[]),['コーヒー']);
});
test('excludes selected/archived tags and limits stable catalog order',()=>{
 assert.deepEqual(suggestTags('散歩',{tags:[...catalog.tags,{name:'散歩中',archived:true}]},['散歩']),['朝の散歩']);
 const many={tags:Array.from({length:20},(_,i)=>({name:`a${i}`,archived:false}))};
 assert.equal(suggestTags('a',many,[],99).length,6);
 assert.deepEqual(suggestTags('',catalog,[]),[]);assert.deepEqual(suggestTags('  ',catalog,[]),[]);
 assert.deepEqual(suggestTags('散',catalog,[],0),[]);
});

test('selection cap matches record validation without changing current selections',()=>{
 const chosen=Array.from({length:20},(_,i)=>`chosen${i}`),before=[...chosen];
 assert.deepEqual(suggestTags('散歩',catalog,chosen),[]);
 assert.deepEqual(chosen,before);assert.deepEqual(suggestTags('散歩',catalog,chosen.slice(0,19)),['散歩','朝の散歩']);
});


test('selection consumes the exact query and keeps every other byte',()=>{
 for(const [before,name,after] of [
  ['散歩','散歩',''],['散','散歩',''],['歩','散歩',''],
  ['今日は散歩した','散歩','今日はした'],['朝の散歩','散歩','朝の'],
  ['本文\n散歩、終わり','散歩','本文\n、終わり'],
  ['  ＣＯＦ  ','Coffee','    '],['本文\n「散」、','散歩','本文\n「」、'],
 ]){
  const match=tagSuggestions(before,catalog,[]).find(tag=>tag.name===name);
  assert.ok(match,`${before}: suggestion`);
  const result=consumeTagSuggestion(before,catalog,[],match);
  assert.equal(result.note,after,before);assert.deepEqual(result.chosen,[name]);
 }
});

test('the final query wins over the same complete tag in earlier prose',()=>{
 for(const [before,name,after] of [
  ['朝にコーヒーを飲んだ。 コー','コーヒー','朝にコーヒーを飲んだ。 '],
  ['朝にコーヒーを飲んだ。 コーヒー','コーヒー','朝にコーヒーを飲んだ。 '],
  ['散歩した。 散','散歩','散歩した。 '],
  ['散歩 散歩','散歩','散歩 '],
  ['散歩して散歩した','散歩','散歩してした'],
  ['Coffee ＣＯＦ','Coffee','Coffee '],
 ]){
  const match=tagSuggestions(before,catalog,[]).find(tag=>tag.name===name);
  assert.ok(match);assert.equal(consumeTagSuggestion(before,catalog,[],match).note,after,before);
 }
});

test('normalized matching maps to whole raw graphemes instead of normalized string offsets',()=>{
 const extra={tags:[...catalog.tags,...['ガラス','Café','リットル','会社','ος'].map(name=>({name,archived:false}))]};
 for(const [before,name,after] of [
  ['😀本文 ｺｰﾋｰ','コーヒー','😀本文 '],['😀 ｶﾞ','ガラス','😀 '],
  ['前 Cafe\u0301 後','Café','前  後'],['前 ㍑ 後','リットル','前  後'],
  ['前 ΟΣ 後','ος','前  後'],
 ]){
  const match=tagSuggestions(before,extra,[]).find(tag=>tag.name===name);
  assert.ok(match,before);assert.equal(consumeTagSuggestion(before,extra,[],match).note,after,before);
 }
 // A partial match inside the single glyph ㍿ cannot safely remove only 会社.
 const match=tagSuggestions('㍿',extra,[]).find(tag=>tag.name==='会社');
 assert.ok(match);assert.equal(match.start,null);
 assert.equal(consumeTagSuggestion('㍿',extra,[],match).note,'㍿');
 assert.deepEqual(consumeTagSuggestion('㍿',extra,[],match).chosen,['会社']);
});

test('stale, duplicate, capped, renamed and archived selections never consume input',()=>{
 const note='散',match=tagSuggestions(note,catalog,[])[0];
 for(const text of ['散歩','新しい本文 散','読書',''])assert.equal(consumeTagSuggestion(text,catalog,[],match),null);
 assert.equal(consumeTagSuggestion(note,catalog,['散歩'],match),null);
 assert.equal(consumeTagSuggestion(note,catalog,Array.from({length:20},(_,i)=>`chosen${i}`),match),null);
 assert.equal(consumeTagSuggestion(note,{tags:catalog.tags.filter(tag=>tag.name!=='散歩')},[],match),null);
 assert.equal(consumeTagSuggestion(note,{tags:catalog.tags.map(tag=>({...tag,archived:tag.name==='散歩'}))},[],match),null);
 assert.equal(consumeTagSuggestion(note,catalog,[],{...match,start:1}),null);
 assert.equal(consumeTagSuggestion(note,catalog,[],{...match,query:'別の文字'}),null);
});

test('selection offsets follow the removed span and existing chosen tags stay unchanged',()=>{
 const note='前 散歩 後',chosen=['読書'],match=tagSuggestions(note,catalog,chosen)[0],before=[...chosen];
 for(const [start,end,expectedStart,expectedEnd] of [[0,1,0,1],[2,4,2,2],[3,3,2,2],[5,6,3,4],[1,6,1,4]]){
  const next=consumeTagSuggestion(note,catalog,chosen,match,start,end);
  assert.equal(next.selectionStart,expectedStart);assert.equal(next.selectionEnd,expectedEnd);
  assert.deepEqual(next.chosen,['読書','散歩']);
 }
 assert.deepEqual(chosen,before);assert.equal(note,'前 散歩 後');
});


test('browsers without Segmenter can still select tags without risking draft text',()=>{
 const original=Intl.Segmenter;
 try{
  Intl.Segmenter=undefined;
  const match=tagSuggestions('散歩',catalog,[])[0];assert.equal(match.name,'散歩');
  const next=consumeTagSuggestion('散歩',catalog,[],match);
  assert.equal(next.note,'散歩');assert.deepEqual(next.chosen,['散歩']);
 }finally{Intl.Segmenter=original;}
});

test('suggestion quantities follow the existing picker step and limits',()=>{
 for(const [value,change,expected] of [[1,-1,1],[1,1,2],[3,-1,2],[0.5,-1,0.5],[0.5,1,1.5],[1.5,-1,1],[999999.5,1,1000000],[1000000,1,1000000]])assert.equal(stepSuggestionQuantity(value,change),expected);
 for(const invalid of [NaN,Infinity,0,-1,1000001])assert.ok(Object.is(stepSuggestionQuantity(invalid,1),invalid));
});
