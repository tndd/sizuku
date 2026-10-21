import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestTags,normalizeTagQuery} from '../lib/tag-suggestions.ts';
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
