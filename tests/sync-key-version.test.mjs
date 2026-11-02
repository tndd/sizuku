import test from 'node:test';
import assert from 'node:assert/strict';
import {createCipheriv,createHash,randomBytes} from 'node:crypto';
import {createSyncServer,SyncError,ENCRYPTION_OVERHEAD,LEGACY_ENCRYPTION_OVERHEAD} from '../lib/sync-server.ts';
import {syncConfig} from '../lib/sync-auth.ts';
import {syncHandlers} from '../lib/sync-http.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';
const KEY=Buffer.from('0123456789abcdef0123456789abcdef'); // synthetic key, version 1
const KEY2=Buffer.from('fedcba9876543210fedcba9876543210'); // synthetic key, version 2
const KEY9=randomBytes(32); // an unrelated key the reading server may not hold
const base={owner:'tndd',repo:'sizuku_storage',appOwner:'tndd',appRepo:'sizuku',branch:'main',token:'synthetic-test-token',ownerSubject:'owner-subject'};
const asKeys=(currentVersion,current,previous=[])=>({...base,keys:{currentVersion,current,previous}});
const request=new Request('https://example.test/api/sync');
const verify=async()=>({subject:'owner-subject'});
const archive={format:'sizuku-v1',records:[],tags:['synthetic']};
const digest=b=>createHash('sha256').update(b).digest('hex');
const code=expected=>e=>e instanceof SyncError&&e.code===expected;
const chunkPaths=f=>[...f.files.keys()].filter(p=>p.startsWith('sync-v1/chunks/'));

/** Hand-build a snapshot exactly as the pre-versioning server stored it:
 * legacy envelope (IV || ciphertext || tag, no version byte), a version 2
 * alias, a manifest and a head, written straight into the fixture tree. */
function seedLegacySnapshot(f,{key=KEY,value=archive,device='journal',generation=7}={}){
 const bytes=Buffer.from(JSON.stringify(value));
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 const stored=Buffer.concat([iv,cipher.update(bytes),cipher.final(),cipher.getAuthTag()]);
 assert.equal(stored.length,bytes.length+LEGACY_ENCRYPTION_OVERHEAD);
 const plainDigest=digest(bytes);
 f.files.set(`sync-v1/chunks/${digest(stored)}.bin`,stored);
 f.files.set(`sync-v1/aliases/${plainDigest}.json`,Buffer.from(JSON.stringify({version:2,digest:digest(stored),bytes:stored.length,plainBytes:bytes.length})));
 const manifest={version:1,device,digest:plainDigest,bytes:bytes.length,chunks:[{digest:plainDigest,bytes:bytes.length}]};
 const manifestBytes=Buffer.from(JSON.stringify(manifest));
 f.files.set(`sync-v1/manifests/${digest(manifestBytes)}.json`,manifestBytes);
 f.files.set(`sync-v1/heads/${device}.json`,Buffer.from(JSON.stringify({version:1,device,manifest:digest(manifestBytes),generation})));
 return {bytes,plainDigest};
}

test('new chunks carry the current key version byte and roundtrip',async()=>{
 const f=githubFixture(),s=createSyncServer(asKeys(2,KEY2),verify,f.fetcher);
 await s.publish(request,'phone',archive,null);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);
 const stored=f.files.get(chunkPaths(f)[0]);
 assert.equal(stored[0],2);
 assert.equal(stored.length,Buffer.from(JSON.stringify(archive)).length+ENCRYPTION_OVERHEAD);
});

test('the pre-versioning bare key config writes version 1 envelopes',async()=>{
 const f=githubFixture(),s=createSyncServer({...base,key:KEY},verify,f.fetcher);
 await s.publish(request,'phone',archive,null);
 assert.equal(f.files.get(chunkPaths(f)[0])[0],1);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);
});

test('legacy unversioned chunks stay readable: bare key, version 1 key, and legacy key held only as a previous key',async()=>{
 for(const config of [{...base,key:KEY},asKeys(1,KEY),asKeys(2,KEY2,[{version:1,key:KEY}]),asKeys(9,KEY9,[{version:5,key:KEY}])]){
  const f=githubFixture();seedLegacySnapshot(f);
  const s=createSyncServer(config,verify,f.fetcher);
  assert.deepEqual((await s.readDevice(request,'journal')).archive,archive);
 }
 const f=githubFixture();seedLegacySnapshot(f);
 await assert.rejects(createSyncServer(asKeys(2,KEY2),verify,f.fetcher).readDevice(request,'journal'),code('integrity_error'));
 await assert.rejects(createSyncServer(base,verify,f.fetcher).readDevice(request,'journal'),code('integrity_error'));
});

test('key rotation: old chunks keep reading under the previous key, new chunks are written under the new version',async()=>{
 const f=githubFixture(),before=createSyncServer(asKeys(1,KEY),verify,f.fetcher);
 const first=await before.publish(request,'phone',archive,null);
 const rotated=createSyncServer(asKeys(2,KEY2,[{version:1,key:KEY}]),verify,f.fetcher);
 // Chunks written before the rotation still decrypt.
 assert.deepEqual((await rotated.readDevice(request,'phone')).archive,archive);
 const updated={...archive,tags:['after-rotation']};
 await rotated.publish(request,'phone',updated,first.headSha);
 assert.deepEqual((await rotated.readDevice(request,'phone')).archive,updated);
 // The post-rotation snapshot's chunk carries version 2.
 const described=await rotated.describeDevice(request,'phone');
 const alias=JSON.parse(f.files.get(`sync-v1/aliases/${described.snapshot.chunks[0].digest}.json`).toString('utf8'));
 assert.equal(f.files.get(`sync-v1/chunks/${alias.digest}.bin`)[0],2);
 // The pre-rotation chunk is still fetchable by its plaintext digest.
 const oldAliasDigest=digest(Buffer.from(JSON.stringify(archive)));
 assert.deepEqual(await rotated.readChunk(request,oldAliasDigest),Buffer.from(JSON.stringify(archive)));
 // A server that dropped the old key can no longer read the old chunks.
 await assert.rejects(createSyncServer(asKeys(2,KEY2),verify,f.fetcher).readChunk(request,oldAliasDigest),code('integrity_error'));
});

test('a versioned chunk naming a key the server does not hold is an integrity error',async()=>{
 const f=githubFixture(),writer=createSyncServer(asKeys(9,KEY9),verify,f.fetcher);
 await writer.publish(request,'phone',archive,null);
 const reader=createSyncServer(asKeys(2,KEY2,[{version:1,key:KEY}]),verify,f.fetcher);
 await assert.rejects(reader.readDevice(request,'phone'),code('integrity_error'));
 const check=await reader.checkSync(request,'phone');
 assert.equal(check.status,'failed');assert.equal(check.error,'integrity_error');
});

test('checkSync reports ok with counts for an encrypted archive, and fails distinctly under a wrong key',async()=>{
 const f=githubFixture(),s=createSyncServer(asKeys(1,KEY),verify,f.fetcher);
 await s.publish(request,'journal',archive,null);
 assert.deepEqual(await s.checkSync(request,'journal'),{device:'journal',status:'ok',head:true,generation:1,chunks:1,encryptedChunks:1,plaintextChunks:0});
 const wrong=createSyncServer(asKeys(1,KEY2),verify,f.fetcher);
 const failed=await wrong.checkSync(request,'journal');
 assert.equal(failed.status,'failed');assert.equal(failed.error,'integrity_error');assert.equal(failed.head,true);assert.equal(failed.generation,1);
});

test('checkSync treats plaintext-only storage and an absent snapshot as normal',async()=>{
 const f=githubFixture(),s=createSyncServer({...base,key:KEY},verify,f.fetcher);
 assert.deepEqual(await s.checkSync(request,'journal'),{device:'journal',status:'ok',head:false,generation:null,chunks:0,encryptedChunks:0,plaintextChunks:0});
 const plain=createSyncServer(base,verify,f.fetcher);
 await plain.publish(request,'journal',archive,null);
 assert.deepEqual(await s.checkSync(request,'journal'),{device:'journal',status:'ok',head:true,generation:1,chunks:1,encryptedChunks:0,plaintextChunks:1});
});

test('end to end: plaintext publish, versioned rewrite, rotation, and the self-check at every stage',async()=>{
 const f=githubFixture();
 const plain=createSyncServer(base,verify,f.fetcher);
 const first=await plain.publish(request,'journal',archive,null);
 // Stage 1: plaintext archive as stored before encryption existed.
 let check=await plain.checkSync(request,'journal');
 assert.equal(check.status,'ok');assert.equal(check.plaintextChunks,1);assert.equal(check.encryptedChunks,0);
 // Stage 2: a keyed server publishes over it; new chunks are versioned.
 const keyed=createSyncServer(asKeys(1,KEY),verify,f.fetcher);
 assert.deepEqual((await keyed.readDevice(request,'journal')).archive,archive);
 const second=await keyed.publish(request,'journal',{...archive,tags:['encrypted']},first.headSha);
 check=await keyed.checkSync(request,'journal');
 assert.equal(check.status,'ok');assert.equal(check.encryptedChunks,1);assert.equal(check.plaintextChunks,0);
 const stage2Alias=JSON.parse(f.files.get(`sync-v1/aliases/${(await keyed.describeDevice(request,'journal')).snapshot.chunks[0].digest}.json`).toString('utf8'));
 assert.equal(f.files.get(`sync-v1/chunks/${stage2Alias.digest}.bin`)[0],1);
 // Stage 3: rotate to version 2 keeping version 1 readable; old data reads,
 // a further publish succeeds, and the self-check stays green.
 const rotated=createSyncServer(asKeys(2,KEY2,[{version:1,key:KEY}]),verify,f.fetcher);
 assert.deepEqual((await rotated.readDevice(request,'journal')).archive,{...archive,tags:['encrypted']});
 await rotated.publish(request,'journal',{...archive,tags:['rotated']},second.headSha);
 check=await rotated.checkSync(request,'journal');
 assert.equal(check.status,'ok');assert.equal(check.generation,3);
 // Stage 4: a server with a wrong key is caught by the check, not by a sync.
 const wrong=createSyncServer(asKeys(2,randomBytes(32),[{version:1,key:randomBytes(32)}]),verify,f.fetcher);
 check=await wrong.checkSync(request,'journal');
 assert.equal(check.status,'failed');assert.equal(check.error,'integrity_error');
 await assert.rejects(wrong.readDevice(request,'journal'),code('integrity_error'));
});

test('through the HTTP adapter, action check reports the stored state without exposing it',async()=>{
 const f=githubFixture();
 const env={VERCEL:'1',VERCEL_ENV:'production',SIZUKU_GITHUB_TOKEN:'synthetic-token',SIZUKU_SYNC_KEY:KEY.toString('base64'),SIZUKU_SYNC_KEY_VERSION:'1'};
 const h=syncHandlers(env,f.fetcher),origin='https://sizuku-six.vercel.app';
 const req=body=>new Request(origin+'/api/sync',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const empty=await h.sync(req({action:'check'}));assert.equal(empty.status,200);
 assert.deepEqual(await empty.json(),{device:'journal',status:'ok',head:false,generation:null,chunks:0,encryptedChunks:0,plaintextChunks:0});
 const s=createSyncServer({...base,key:KEY},verify,f.fetcher);
 await s.publish(request,'journal',archive,null);
 const ok=await h.sync(req({action:'check'}));assert.equal(ok.status,200);
 const okBody=await ok.json();
 assert.equal(okBody.status,'ok');assert.equal(okBody.encryptedChunks,1);assert.ok(!('archive' in okBody));
 const wrongHandlers=syncHandlers({...env,SIZUKU_SYNC_KEY:KEY2.toString('base64')},f.fetcher);
 const failed=await wrongHandlers.sync(req({action:'check'}));assert.equal(failed.status,200);
 const failedBody=await failed.json();
 assert.equal(failedBody.status,'failed');assert.equal(failedBody.error,'integrity_error');
});

test('key set env parsing: versions and old keys accepted, anything malformed fails closed',()=>{
 const local={SIZUKU_GITHUB_TOKEN: ['synthetic','token'].join('-'),SIZUKU_LOCAL_ORIGIN:'http://127.0.0.1:3020'};
 const plain=syncConfig(local);
 assert.equal(plain.key,null);assert.equal(plain.keys,null);
 const v1=syncConfig({...local,SIZUKU_SYNC_KEY:KEY.toString('base64')});
 assert.deepEqual(v1.key,KEY);assert.equal(v1.keys.currentVersion,1);assert.deepEqual(v1.keys.previous,[]);
 const rotated=syncConfig({...local,SIZUKU_SYNC_KEY:KEY2.toString('base64'),SIZUKU_SYNC_KEY_VERSION:'2',SIZUKU_SYNC_OLD_KEYS:`1:${KEY.toString('base64')}`});
 assert.equal(rotated.keys.currentVersion,2);assert.deepEqual(rotated.keys.current,KEY2);
 assert.deepEqual(rotated.keys.previous,[{version:1,key:KEY}]);
 for(const bad of [
  {SIZUKU_SYNC_KEY_VERSION:'0'},{SIZUKU_SYNC_KEY_VERSION:'256'},{SIZUKU_SYNC_KEY_VERSION:'x'},
  {SIZUKU_SYNC_OLD_KEYS:'1:not-base64!!'},{SIZUKU_SYNC_OLD_KEYS:`1:${Buffer.alloc(16).toString('base64')}`},
  {SIZUKU_SYNC_OLD_KEYS:`1:${KEY.toString('base64')},1:${KEY2.toString('base64')}`},
  {SIZUKU_SYNC_KEY_VERSION:'2',SIZUKU_SYNC_OLD_KEYS:`2:${KEY.toString('base64')}`},
  {SIZUKU_SYNC_OLD_KEYS:'garbage'}
 ])assert.equal(syncConfig({...local,SIZUKU_SYNC_KEY:KEY.toString('base64'),...bad}),null,bad.SIZUKU_SYNC_OLD_KEYS??bad.SIZUKU_SYNC_KEY_VERSION);
 // Rotation settings without a current key are an operator error, not plaintext mode.
 assert.equal(syncConfig({...local,SIZUKU_SYNC_OLD_KEYS:`1:${KEY.toString('base64')}`}),null);
 assert.equal(syncConfig({...local,SIZUKU_SYNC_KEY_VERSION:'2'}),null);
});

test('invalid key set configurations are rejected at construction',()=>{
 assert.throws(()=>createSyncServer(asKeys(0,KEY),verify,githubFixture().fetcher),code('invalid_config'));
 assert.throws(()=>createSyncServer(asKeys(256,KEY),verify,githubFixture().fetcher),code('invalid_config'));
 assert.throws(()=>createSyncServer(asKeys(2,KEY2,[{version:2,key:KEY}]),verify,githubFixture().fetcher),code('invalid_config'));
 assert.throws(()=>createSyncServer(asKeys(2,KEY2,[{version:1,key:Buffer.alloc(16)}]),verify,githubFixture().fetcher),code('invalid_config'));
 assert.throws(()=>createSyncServer({...base,key:Buffer.alloc(16)},verify,githubFixture().fetcher),code('invalid_config'));
});
