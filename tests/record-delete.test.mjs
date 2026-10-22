import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB,IDBObjectStore} from 'fake-indexeddb';
import {emptyArchive,removeRecord,replaceRecord} from '../lib/model.ts';
import {addRecord,deleteRecord,readArchive,updateRecord} from '../lib/storage.ts';
import {mergeSyncedArchive,ArchiveConflict} from '../lib/sync-merge.ts';
globalThis.indexedDB=indexedDB;
const record={id:'00000000-0000-4000-8000-000000000071',at:'2026-10-21T00:00:00Z',rating:3,ratingExplicit:true,note:'synthetic only',tags:['散歩'],quantities:{散歩:2}};
const base={...emptyArchive(),records:[record]};
test('delete preserves catalog/archive fields and rejects a changed or absent original',()=>{
 const next=removeRecord(base,record);assert.deepEqual(next.records,[]);assert.deepEqual(next.tags,base.tags);assert.deepEqual(base.records,[record]);
 assert.throws(()=>removeRecord(next,record),/別の操作/);
 assert.throws(()=>removeRecord(replaceRecord(base,record,{...record,note:'changed'}),record),/別の操作/);
});
test('existing three-way sync propagates deletion and rejects delete versus concurrent edit',()=>{
 const deleted=removeRecord(base,record);
 assert.deepEqual(mergeSyncedArchive(base,deleted,base).records,[]);
 assert.deepEqual(mergeSyncedArchive(base,base,deleted).records,[]);
 const changed=replaceRecord(base,record,{...record,note:'remote changed'});
 assert.throws(()=>mergeSyncedArchive(base,deleted,changed),ArchiveConflict);
});
test('atomic deletion persists and does not delete a stale edited record',async()=>{
 await addRecord(record);const changed={...record,note:'updated'};await updateRecord(record,changed);
 await assert.rejects(deleteRecord(record),/別の操作/);assert.deepEqual((await readArchive()).records,[changed]);
 await deleteRecord(changed);assert.deepEqual((await readArchive()).records,[]);
 await assert.rejects(deleteRecord(changed),/別の操作/);
});

test('failed delete transaction preserves persisted original and is retryable',async()=>{
 const fresh={...record,id:'00000000-0000-4000-8000-000000000072'};await addRecord(fresh);
 const originalPut=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(){throw Error('synthetic write failure');};
 try{await assert.rejects(deleteRecord(fresh),/synthetic write failure/);}finally{IDBObjectStore.prototype.put=originalPut;}
 assert.deepEqual((await readArchive()).records,[fresh]);await deleteRecord(fresh);assert.deepEqual((await readArchive()).records,[]);
});
