import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createSyncServer,SyncError,CHUNK_BYTES,ENCRYPTION_OVERHEAD} from '../lib/sync-server.ts';
import {chunkArchiveBytes} from '../lib/sync-chunks.ts';
import {syncConfig} from '../lib/sync-auth.ts';
import {syncHandlers} from '../lib/sync-http.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';
const KEY=Buffer.from('0123456789abcdef0123456789abcdef'); // synthetic 32-byte test key
const OTHER_KEY=randomBytes(32);
const base={owner:'tndd',repo:'sizuku_storage',appOwner:'tndd',appRepo:'sizuku',branch:'main',token:'synthetic-test-token',ownerSubject:'owner-subject'};
const keyed={...base,key:KEY};
const request=new Request('https://example.test/api/sync');
const verify=async()=>({subject:'owner-subject'});
const archive={format:'sizuku-v1',records:[],tags:['synthetic']};
const digest=b=>createHash('sha256').update(b).digest('hex');
const code=expected=>e=>e instanceof SyncError&&e.code===expected;
const chunkPaths=f=>[...f.files.keys()].filter(p=>p.startsWith('sync-v1/chunks/'));
const aliasPaths=f=>[...f.files.keys()].filter(p=>p.startsWith('sync-v1/aliases/'));
function plainChunks(value){const bytes=Buffer.from(JSON.stringify(value)),out=[];for(let i=0;i<bytes.length;i+=CHUNK_BYTES)out.push(bytes.subarray(i,i+CHUNK_BYTES));return {bytes,out};}

test('with a key, publish stores ciphertext chunks addressed by ciphertext digest and roundtrips',async()=>{
 const f=githubFixture(),s=createSyncServer(keyed,verify,f.fetcher);
 await s.publish(request,'phone',archive,null);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);
 const {out}=plainChunks(archive),paths=chunkPaths(f),aliases=aliasPaths(f);
 assert.equal(paths.length,out.length);assert.equal(aliases.length,out.length);
 for(const [i,path] of paths.entries()){
  const stored=f.files.get(path);
  // The file name is the hash of what is stored (the ciphertext), never the plaintext hash.
  assert.equal(path,`sync-v1/chunks/${digest(stored)}.bin`);
  assert.notEqual(path,`sync-v1/chunks/${digest(out[i])}.bin`);
  assert.equal(stored.length,out[i].length+ENCRYPTION_OVERHEAD);
  assert.ok(!stored.includes(Buffer.from('synthetic'))&&!stored.includes(Buffer.from('"records"')));
  const alias=JSON.parse(f.files.get(aliases[i]).toString('utf8'));
  assert.equal(alias.version,2);assert.equal(alias.digest,digest(stored));assert.equal(alias.bytes,stored.length);assert.equal(alias.plainBytes,out[i].length);
 }
 // Client-visible digests stay the plaintext ones, and reads return plaintext.
 const described=await s.describeDevice(request,'phone');
 assert.deepEqual(described.snapshot.chunks,out.map(c=>({digest:digest(c),bytes:c.length})));
 assert.deepEqual(await s.readChunk(request,digest(out[0])),Buffer.from(out[0]));
});

test('with a key, the client stage/commit flow works unchanged and stored chunks are ciphertext',async()=>{
 const f=githubFixture(),s=createSyncServer(keyed,verify,f.fetcher);
 const {bytes,out}=plainChunks(archive),chunks=[];
 for(const part of out){const staged=await s.stageChunk(request,part);assert.deepEqual(staged,{digest:digest(part),bytes:part.length});chunks.push(staged);}
 const manifest={version:1,device:'journal',digest:digest(bytes),bytes:bytes.length,chunks};
 const result=await s.commitStaged(request,manifest,null);
 const described=await s.describeDevice(request,'journal');
 assert.equal(described.headSha,result.headSha);assert.deepEqual(described.snapshot,manifest);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,archive);
 for(const path of chunkPaths(f))assert.equal(path,`sync-v1/chunks/${digest(f.files.get(path))}.bin`);
});

test('without a key nothing changes: plaintext chunks, plaintext names, no aliases',async()=>{
 const f=githubFixture(),s=createSyncServer(base,verify,f.fetcher);
 await s.publish(request,'phone',archive,null);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);
 const {out}=plainChunks(archive);
 assert.deepEqual(chunkPaths(f),out.map(c=>`sync-v1/chunks/${digest(c)}.bin`));
 assert.deepEqual(f.files.get(chunkPaths(f)[0]),Buffer.from(out[0]));
 assert.equal(aliasPaths(f).length,0);
});

test('a keyed server still reads a legacy plaintext snapshot, then writes encrypted updates',async()=>{
 const f=githubFixture(),plain=createSyncServer(base,verify,f.fetcher);
 const first=await plain.publish(request,'phone',archive,null);
 const s=createSyncServer(keyed,verify,f.fetcher);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);
 const updated={...archive,tags:['rotated']};
 await s.publish(request,'phone',updated,first.headSha);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,updated);
 // The new snapshot's chunk is encrypted; the orphaned legacy chunk is left for the later purge stage.
 const names=chunkPaths(f).map(p=>p.split('/').at(-1).slice(0,-4));
 assert.ok(names.includes(digest(plainChunks(updated).out[0]))===false);
 assert.equal(aliasPaths(f).length,1);
});

test('tampering with a stored chunk or alias is an integrity error, as is a wrong or missing key',async()=>{
 const f=githubFixture(),s=createSyncServer(keyed,verify,f.fetcher);
 await s.publish(request,'phone',archive,null);
 const path=chunkPaths(f)[0],original=f.files.get(path),forged=Buffer.from(original);forged[20]^=0xff;f.files.set(path,forged);
 await assert.rejects(s.readDevice(request,'phone'),code('integrity_error'));
 f.files.set(path,original);
 const aliasPath=aliasPaths(f)[0],alias=JSON.parse(f.files.get(aliasPath).toString('utf8'));alias.digest=digest(Buffer.from('other'));f.files.set(aliasPath,Buffer.from(JSON.stringify(alias)));
 await assert.rejects(s.readDevice(request,'phone'),code('integrity_error'));
 const g=githubFixture(),t=createSyncServer(keyed,verify,g.fetcher);await t.publish(request,'phone',archive,null);
 await assert.rejects(createSyncServer({...base,key:OTHER_KEY},verify,g.fetcher).readDevice(request,'phone'),code('integrity_error'));
 await assert.rejects(createSyncServer(base,verify,g.fetcher).readDevice(request,'phone'),code('integrity_error'));
});

test('multi-chunk snapshot encrypts every chunk and reconstructs exactly',async()=>{
 const big={...archive,records:Array.from({length:200},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-18T09:00:00+09:00',rating:3,ratingExplicit:true,note:'日'.repeat(3000),tags:[]}))};
 const f=githubFixture(),s=createSyncServer(keyed,verify,f.fetcher);
 await s.publish(request,'phone',big,null);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,big);
 const {out}=plainChunks(big),plainNames=new Set(out.map(c=>digest(c)));
 assert.ok(chunkPaths(f).length>=3);assert.equal(aliasPaths(f).length,chunkPaths(f).length);
 for(const path of chunkPaths(f)){assert.equal(path,`sync-v1/chunks/${digest(f.files.get(path))}.bin`);assert.ok(!plainNames.has(path.split('/').at(-1).slice(0,-4)));}
});

test('with a key, a second sync whose leading chunk is unchanged succeeds and rewrites nothing already stored',async()=>{
 // The real client stages every chunk of every snapshot, so the leading chunk
 // of a growing archive is re-staged byte-identically on the second sync.
 // Record-boundary chunking keeps the leading chunk identical under append.
 const rec=i=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-18T09:00:00+09:00',rating:3,ratingExplicit:true,note:'日'.repeat(3000),tags:[]});
 const big={...archive,records:Array.from({length:95},(_,i)=>rec(i+1))};
 const bigger={...big,records:[...big.records,{id:'00000000-0000-4000-8000-000000000999',at:'2026-10-19T09:00:00+09:00',rating:5,ratingExplicit:true,note:'tail',tags:[]}]};
 const bigBytes=Buffer.from(JSON.stringify(big)),biggerBytes=Buffer.from(JSON.stringify(bigger));
 assert.ok(bigBytes.length>CHUNK_BYTES&&bigBytes.length<2*CHUNK_BYTES);
 assert.equal(digest(chunkArchiveBytes(bigBytes)[0]),digest(chunkArchiveBytes(biggerBytes)[0]));
 async function clientSync(s,value,device,expectedHeadSha){
  const bytes=Buffer.from(JSON.stringify(value)),chunks=[];
  for(const part of chunkArchiveBytes(bytes))chunks.push(await s.stageChunk(request,part));
  const manifest={version:1,device,digest:digest(bytes),bytes:bytes.length,chunks};
  return s.commitStaged(request,manifest,expectedHeadSha);
 }
 const f=githubFixture(),s=createSyncServer(keyed,verify,f.fetcher);
 const first=await clientSync(s,big,'journal',null);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,big);
 // Snapshot what is stored, then run the tail-only second sync.
 const storedBefore=new Map([...f.files].filter(([p])=>p.startsWith('sync-v1/chunks/')||p.startsWith('sync-v1/aliases/')));
 const chunksBefore=chunkPaths(f).length,aliasesBefore=aliasPaths(f).length;
 await clientSync(s,bigger,'journal',first.headSha);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,bigger);
 // Idempotency: re-staging the unchanged chunk wrote nothing — every stored
 // chunk and alias keeps its exact bytes, and storage grows only by the new
 // tail chunk and its alias (no orphaned re-encryptions).
 for(const [path,bytes] of storedBefore)assert.deepEqual(f.files.get(path),bytes);
 assert.equal(chunkPaths(f).length,chunksBefore+1);
 assert.equal(aliasPaths(f).length,aliasesBefore+1);
 // Staging the same chunk yet again still succeeds and still writes nothing.
 const leadChunk=chunkArchiveBytes(bigBytes)[0];
 const again=await s.stageChunk(request,leadChunk);
 assert.deepEqual(again,{digest:digest(leadChunk),bytes:leadChunk.length});
 for(const [path,bytes] of storedBefore)assert.deepEqual(f.files.get(path),bytes);
});

test('with a key, re-publishing an overlapping snapshot succeeds',async()=>{
 const rec=i=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-18T09:00:00+09:00',rating:3,ratingExplicit:true,note:'日'.repeat(3000),tags:[]});
 const big={...archive,records:Array.from({length:95},(_,i)=>rec(i+1))};
 const bigger={...big,records:[...big.records,{id:'00000000-0000-4000-8000-000000000999',at:'2026-10-19T09:00:00+09:00',rating:5,ratingExplicit:true,note:'tail',tags:[]}]};
 const f=githubFixture(),s=createSyncServer(keyed,verify,f.fetcher);
 const first=await s.publish(request,'phone',big,null);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,big);
 await s.publish(request,'phone',bigger,first.headSha);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,bigger);
 // Republishing the identical snapshot is a no-op success too.
 const current=await s.readDevice(request,'phone');
 await s.publish(request,'phone',bigger,current.headSha);
 assert.deepEqual((await s.readDevice(request,'phone')).archive,bigger);
});

test('sync key parsing: valid base64 32 bytes accepted, absent is plaintext mode, malformed fails closed',()=>{
 const local={SIZUKU_GITHUB_TOKEN:'test',SIZUKU_LOCAL_ORIGIN:'http://127.0.0.1:3020'};
 const withKey=syncConfig({...local,SIZUKU_SYNC_KEY:KEY.toString('base64')});
 assert.ok(Buffer.isBuffer(withKey.key));assert.equal(withKey.key.length,32);assert.deepEqual(withKey.key,KEY);
 assert.equal(syncConfig(local).key,null);
 assert.equal(syncConfig({...local,SIZUKU_SYNC_KEY:'not base64!!'}),null);
 assert.equal(syncConfig({...local,SIZUKU_SYNC_KEY:Buffer.alloc(16).toString('base64')}),null);
 const prod=syncConfig({VERCEL:'1',VERCEL_ENV:'production',SIZUKU_GITHUB_TOKEN:'test',SIZUKU_SYNC_KEY:KEY.toString('base64')});
 assert.deepEqual(prod.key,KEY);
});

test('through the HTTP adapter with SIZUKU_SYNC_KEY set, the client flow returns plaintext while storage is ciphertext',async()=>{
 const f=githubFixture(),env={VERCEL:'1',VERCEL_ENV:'production',SIZUKU_GITHUB_TOKEN:'synthetic-token',SIZUKU_SYNC_KEY:KEY.toString('base64')};
 const h=syncHandlers(env,f.fetcher),origin='https://sizuku-six.vercel.app';
 const req=body=>new Request(origin+'/api/sync',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const bytes=Buffer.from(JSON.stringify(archive)),staged=await h.sync(req({action:'stage',content:bytes.toString('base64')}));
 assert.equal(staged.status,200);const stagedBody=await staged.json();
 assert.equal(stagedBody.digest,digest(bytes));assert.equal(stagedBody.bytes,bytes.length);assert.ok(stagedBody.staged);
 const snapshot={version:1,device:'journal',digest:digest(bytes),bytes:bytes.length,chunks:[{digest:digest(bytes),bytes:bytes.length}]};
 const committed=await h.sync(req({action:'commit',snapshot,expectedHeadSha:null,staged:[stagedBody.staged]}));assert.equal(committed.status,200);
 const chunk=await h.sync(req({action:'chunk',digest:digest(bytes)}));assert.equal(chunk.status,200);
 assert.deepEqual(JSON.parse(await chunk.text()),archive);
 const stored=[...f.files.entries()].find(([p])=>p.startsWith('sync-v1/chunks/'));
 assert.equal(stored[0],`sync-v1/chunks/${digest(stored[1])}.bin`);
 assert.ok(!stored[1].includes(Buffer.from('synthetic')));
 assert.equal(aliasPaths(f).length,1);
});
