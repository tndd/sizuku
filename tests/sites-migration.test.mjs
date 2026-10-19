import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {mergeArchive,emptyArchive,validateArchive,catalogFor} from '../lib/model.ts';
import {mergeSyncedArchive} from '../lib/sync-merge.ts';
import {importArchive,readArchive,addRecord} from '../lib/storage.ts';
import {sitesFixture} from './helpers/sites-fixture.mjs';
globalThis.indexedDB=indexedDB;

test('Sites import preserves original fields, null ratings, trash, and catalog after initial sync',()=>{
  const source=sitesFixture(),base=emptyArchive();base.catalog=catalogFor(base);
  const a=mergeArchive(base,source);
  assert.equal(a.records.length,1);assert.equal(a.records[0].ratingExplicit,false);
  assert.equal(a.records[0].at,source.entries[0].recordedAt);assert.deepEqual(a.records[0].quantities,{散歩:2});
  assert.deepEqual(a.catalog,source.catalog);assert.deepEqual(a.sitesArchives,[source]);
  assert.deepEqual(mergeArchive(a,source),a);
  assert.deepEqual(validateArchive(JSON.parse(JSON.stringify(a))),a);
});
test('original snapshots survive three-way sync, further records and export',()=>{
  const base=emptyArchive(),a=mergeArchive(base,sitesFixture());
  const b=mergeSyncedArchive(base,base,a);
  assert.deepEqual(b.sitesArchives,a.sitesArchives);
  const next=mergeArchive(b,{format:'sizuku-v1',records:[{...b.records[0],id:'b0000000-0000-4000-8000-000000000001'}],tags:[]});
  const synced=mergeSyncedArchive(b,next,b);
  assert.equal(synced.records.length,2);assert.deepEqual(synced.sitesArchives,a.sitesArchives);
});
test('demo, malformed source and divergent same-ID imports fail without guessing',()=>{
  const source=sitesFixture(),a=mergeArchive(emptyArchive(),source);
  assert.throws(()=>mergeArchive(a,{...source,environment:'demo'}));
  assert.throws(()=>mergeArchive(a,{...source,entries:[{...source.entries[0],recordedAt:'invalid'}]}));
  assert.throws(()=>mergeArchive(a,{...source,entries:[{...source.entries[0],note:'other version'}]}));
  assert.throws(()=>mergeArchive(a,{...source,trash:[{...source.trash[0],key:'entry:wrong'}]}));
  const changed=structuredClone(source);changed.catalog.tags[0].unit='時間';assert.throws(()=>mergeArchive(a,changed));
});
test('IDB import is atomic, survives another write, and rejects invalid import without replacing data',async()=>{
  await importArchive(sitesFixture());const before=await readArchive();
  await assert.rejects(importArchive({...sitesFixture(),environment:'staging'}));assert.deepEqual(await readArchive(),before);
  await addRecord({...before.records[0],id:'c0000000-0000-4000-8000-000000000001'});
  const after=await readArchive();assert.equal(after.records.length,2);assert.deepEqual(after.sitesArchives,before.sitesArchives);
});
