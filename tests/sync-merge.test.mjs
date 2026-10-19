import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyArchive,catalogFor,replaceCatalog} from '../lib/model.ts';
import {mergeSyncedArchive,ArchiveConflict} from '../lib/sync-merge.ts';
const record=(n,tags=[])=>({id:`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,at:'2026-10-20T00:00:00Z',rating:3,ratingExplicit:true,note:'合成',tags});
const base=mergeSyncedArchive(emptyArchive(),emptyArchive(),emptyArchive());
function color(a,value){return replaceCatalog(a,{...catalogFor(a),groupStyles:{生活:{color:value,icon:'folder'}}});}
test('ordinary and sequential edits use a common base rather than conflict with history',()=>{const blue=color(base,'blue'),rose=color(blue,'rose');assert.equal(mergeSyncedArchive(blue,rose,blue).catalog.groupStyles.生活.color,'rose');assert.equal(mergeSyncedArchive(blue,blue,rose).catalog.groupStyles.生活.color,'rose');});
test('record rename is propagated when the other device did not edit that record',()=>{const b={...base,records:[record(1,['散歩'])]};const catalog={...catalogFor(b),tags:catalogFor(b).tags.map(t=>t.name==='散歩'?{...t,name:'歩く'}:t)};const renamed=replaceCatalog(b,catalog,{from:'散歩',to:'歩く'});const result=mergeSyncedArchive(b,{...b,records:[...b.records,record(2)]},renamed);assert.equal(result.records.length,2);assert.deepEqual(result.records[0].tags,['歩く']);assert.ok(!result.tags.includes('散歩'));});
test('different-device additions merge without loss',()=>{assert.equal(mergeSyncedArchive(base,{...base,records:[record(1)]},{...base,records:[record(2)]}).records.length,2);});
test('true catalog conflicts stop and explicit choices keep both unrelated records',()=>{const b=color(base,'blue'),left={...color(b,'rose'),records:[record(1)]},right={...color(b,'green'),records:[record(2)]};assert.throws(()=>mergeSyncedArchive(b,left,right),ArchiveConflict);for(const choice of ['local','remote']){const result=mergeSyncedArchive(b,left,right,choice);assert.equal(result.records.length,2);assert.equal(result.catalog.groupStyles.生活.color,choice==='local'?'rose':'green');}});
test('divergent same-ID changes need explicit choice',()=>{const b={...base,records:[record(1)]},a={...b,records:[{...record(1),note:'端末'}]},c={...b,records:[{...record(1),note:'保存先'}]};assert.throws(()=>mergeSyncedArchive(b,a,c),ArchiveConflict);assert.equal(mergeSyncedArchive(b,a,c,'local').records[0].note,'端末');});
