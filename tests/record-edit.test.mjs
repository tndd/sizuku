import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {emptyArchive,replaceRecord} from '../lib/model.ts';
import {addRecord,readArchive,updateRecord} from '../lib/storage.ts';
import {mergeSyncedArchive,ArchiveConflict} from '../lib/sync-merge.ts';
globalThis.indexedDB=indexedDB;
const original={id:'00000000-0000-4000-8000-000000000061',at:'2026-10-19T10:00:00+09:00',rating:3,ratingExplicit:false,note:'編集前',tags:['散歩'],quantities:{散歩:2}};
const base={...emptyArchive(),records:[original]};
test('editing preserves identity and allows neutral-only edits while rejecting stale changes',()=>{
 const edited={...original,note:'編集後',rating:5,ratingExplicit:true,tags:['散歩','読書'],quantities:{散歩:2,読書:1.5}};
 const result=replaceRecord(base,original,edited);assert.deepEqual(result.records,[edited]);assert.equal(base.records[0].note,'編集前');
 assert.throws(()=>replaceRecord(result,original,{...edited,note:'古い画面'}),/別の操作/);
 const moved=replaceRecord(base,original,{...original,at:'2026-10-20T10:00:00+09:00'});assert.equal(moved.records[0].at,'2026-10-20T10:00:00+09:00');
 assert.throws(()=>replaceRecord(base,original,{...original,id:'00000000-0000-4000-8000-000000000062'}),/ID/);
 assert.throws(()=>replaceRecord(base,original,{...original,at:'2999-01-01T00:00:00+09:00'}),/未来/);
 const neutralOnly=replaceRecord(base,original,{...original,note:'',tags:[],quantities:{},ratingExplicit:true});assert.equal(neutralOnly.records[0].rating,3);
 assert.throws(()=>replaceRecord(base,original,{...original,quantities:{散歩:NaN}}));
});
test('local edits survive three-way sync; simultaneous divergent edits require resolution',()=>{
 const local=replaceRecord(base,original,{...original,note:'この端末の編集'});
 assert.equal(mergeSyncedArchive(base,local,base).records[0].note,'この端末の編集');
 const remote=replaceRecord(base,original,{...original,note:'別端末の編集'});
 assert.throws(()=>mergeSyncedArchive(base,local,remote),ArchiveConflict);
});
test('atomic storage edit rejects a second stale editor and retains saved changes',async()=>{
 await addRecord(original);const next={...original,note:'保存後'};await updateRecord(original,next);
 await assert.rejects(updateRecord(original,{...original,note:'古い編集画面'}),/別の操作/);
 assert.deepEqual((await readArchive()).records,[next]);
});
