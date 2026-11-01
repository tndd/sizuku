import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {chunkArchiveBytes,CHUNK_BYTES,CHUNK_RECORDS} from '../lib/sync-chunks.ts';
import {createSyncServer,KEEP_GENERATIONS} from '../lib/sync-server.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
const request={method:'POST',headers:new Headers({origin:'https://sizuku-six.vercel.app'})};
const verify=async()=>({subject:'owner-subject'});
const plainConfig={owner:'owner',repo:'data',appOwner:'owner',appRepo:'sizuku',branch:'main',token:'synthetic-token',ownerSubject:'owner-subject'};
const keyConfig={...plainConfig,key:randomBytes(32)};
const enc=new TextEncoder();

function record(i,note=''){return {id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-20T00:00:00.000Z',rating:3,ratingExplicit:true,note,tags:[]};}
function archiveOf(records,tags=[]){return {format:'sizuku-v1',records,tags};}
function bytesOf(value){return Buffer.from(JSON.stringify(value));}
// ~350-byte records, like the real journal's average.
function sizedRecord(i){return record(i,'x'.repeat(180));}
function sizedArchive(n){return archiveOf(Array.from({length:n},(_,i)=>sizedRecord(i+1)));}

test('chunking is deterministic and reassembles byte-exactly',()=>{
 const bytes=bytesOf(sizedArchive(300)),a=chunkArchiveBytes(bytes),b=chunkArchiveBytes(bytes);
 assert.deepEqual(a,b);assert.deepEqual(Buffer.concat(a),bytes);
 assert.equal(a.length,3); // 128 + 128 + 44 records at the count cap
});

test('appending a record leaves every earlier chunk identical',()=>{
 const base=bytesOf(sizedArchive(300));
 const grown=bytesOf(archiveOf([...sizedArchive(300).records,sizedRecord(301)]));
 const a=chunkArchiveBytes(base).map(digest),b=chunkArchiveBytes(grown).map(digest);
 assert.equal(b.length,a.length);
 assert.deepEqual(b.slice(0,-1),a.slice(0,-1));
 assert.notEqual(b.at(-1),a.at(-1));
});

test('editing one record changes only the chunk that contains it',()=>{
 const value=sizedArchive(300);
 const edited=archiveOf(value.records.map((r,i)=>i===150?{...r,note:'edited'}:r),value.tags);
 const a=chunkArchiveBytes(bytesOf(value)).map(digest),b=chunkArchiveBytes(bytesOf(edited)).map(digest);
 assert.equal(b.length,a.length);
 assert.equal(b[0],a[0]);assert.notEqual(b[1],a[1]);assert.equal(b[2],a[2]);
});

test('editing the trailing metadata changes only the last chunk',()=>{
 const value=sizedArchive(300);
 const edited={...value,tags:['新しいタグ']};
 const a=chunkArchiveBytes(bytesOf(value)).map(digest),b=chunkArchiveBytes(bytesOf(edited)).map(digest);
 assert.deepEqual(b.slice(0,-1),a.slice(0,-1));assert.notEqual(b.at(-1),a.at(-1));
});

test('scanner is not confused by braces, quotes or a nested records key inside notes',()=>{
 const tricky=record(1,'{"records":[{"id":"fake"}]} and \\"quoted\\" } ] {');
 const value=archiveOf([tricky,...Array.from({length:200},(_,i)=>sizedRecord(i+2))]);
 const bytes=bytesOf(value),chunks=chunkArchiveBytes(bytes);
 assert.deepEqual(Buffer.concat(chunks),bytes);
 assert.equal(chunks.length,2); // 128 + 73 records
});

test('empty records stay a single chunk and an oversized record is hard-split',()=>{
 const empty=bytesOf(archiveOf([]));
 assert.equal(chunkArchiveBytes(empty).length,1);
 const huge=archiveOf([record(1,'y'.repeat(CHUNK_BYTES+1000))]);
 const chunks=chunkArchiveBytes(bytesOf(huge));
 assert.ok(chunks.length>=2);assert.ok(chunks.every(c=>c.length<=CHUNK_BYTES));
 assert.deepEqual(Buffer.concat(chunks),bytesOf(huge));
});

function treeOf(f){
 const commit=f.commits.get(f.refs.get('main'));
 return f.trees.get(commit.tree);
}
function changedPaths(before,after){
 const out=[];
 for(const p of new Set([...before.keys(),...after.keys()])){
  if(before.get(p)!==after.get(p))out.push(p);
 }
 return out.sort();
}
const blobPosts=f=>f.calls.filter(c=>c.init.method==='POST'&&c.url.includes('/git/blobs'));
const commitPosts=f=>f.calls.filter(c=>c.init.method==='POST'&&c.url.includes('/git/commits'));
const sentBytes=calls=>calls.reduce((n,c)=>n+(c.init.body?Buffer.byteLength(c.init.body):0),0);

test('3000 records: appending one record sends only the changed tail, in one commit',async()=>{
 const f=githubFixture(),s=createSyncServer(plainConfig,verify,f.fetcher);
 const v1=sizedArchive(3000),v1Bytes=bytesOf(v1);
 assert.ok(v1Bytes.length>900_000&&v1Bytes.length<1_300_000);
 const first=await s.publish(request,'journal',v1,null);
 const tree1=treeOf(f),callsBefore=f.calls.length,commitsBefore=commitPosts(f).length;
 const v2=archiveOf([...v1.records,sizedRecord(3001)]);
 const second=await s.publish(request,'journal',v2,first.headSha);
 assert.equal(commitPosts(f).length,commitsBefore+1);
 const delta=f.calls.slice(callsBefore);
 // Sent bytes are the changed chunk plus manifest/head/index blobs, nowhere
 // near the whole archive.
 assert.ok(sentBytes(blobPosts(f).length?delta.filter(c=>c.init.method==='POST'&&c.url.includes('/git/blobs')):[])<v1Bytes.length*0.1);
 const changed=changedPaths(tree1,treeOf(f));
 const changedChunks=changed.filter(p=>p.startsWith('sync-v1/chunks/'));
 assert.equal(changedChunks.length,1);
 assert.deepEqual(changed.filter(p=>!p.startsWith('sync-v1/chunks/')),[
  'sync-v1/generations.json',
  'sync-v1/heads/journal.json',
  `sync-v1/manifests/${second.manifest}.json`,
 ].sort());
 assert.deepEqual((await s.readDevice(request,'journal')).archive,v2);
});

test('3000 records: editing a middle record touches exactly one chunk',async()=>{
 const f=githubFixture(),s=createSyncServer(plainConfig,verify,f.fetcher);
 const v1=sizedArchive(3000);
 const first=await s.publish(request,'journal',v1,null);
 const tree1=treeOf(f),commitsBefore=commitPosts(f).length;
 const edited=archiveOf(v1.records.map((r,i)=>i===1500?{...r,note:'z'.repeat(180)}:r));
 await s.publish(request,'journal',edited,first.headSha);
 assert.equal(commitPosts(f).length,commitsBefore+1);
 const changed=changedPaths(tree1,treeOf(f));
 assert.equal(changed.filter(p=>p.startsWith('sync-v1/chunks/')).length,1);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,edited);
});

test('3000 records with encryption: the append stays incremental',async()=>{
 const f=githubFixture(),s=createSyncServer(keyConfig,verify,f.fetcher);
 const v1=sizedArchive(3000);
 const first=await s.publish(request,'journal',v1,null);
 const tree1=treeOf(f),commitsBefore=commitPosts(f).length,blobsBefore=blobPosts(f).length;
 const v2=archiveOf([...v1.records,sizedRecord(3001)]);
 await s.publish(request,'journal',v2,first.headSha);
 assert.equal(commitPosts(f).length,commitsBefore+1);
 // One new ciphertext chunk + one alias + manifest/head/index blobs.
 assert.ok(blobPosts(f).length-blobsBefore<=5);
 const changed=changedPaths(tree1,treeOf(f));
 assert.equal(changed.filter(p=>p.startsWith('sync-v1/chunks/')).length,1);
 assert.equal(changed.filter(p=>p.startsWith('sync-v1/aliases/')).length,1);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,v2);
});

test('real-size archive (149 records, ~51KB) roundtrips and appends in one commit',async()=>{
 const f=githubFixture(),s=createSyncServer(plainConfig,verify,f.fetcher);
 const v1=archiveOf(Array.from({length:149},(_,i)=>record(i+1,'r'.repeat(140))));
 const bytes=bytesOf(v1);assert.ok(bytes.length>40_000&&bytes.length<70_000);
 const first=await s.publish(request,'journal',v1,null);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,v1);
 const commitsBefore=commitPosts(f).length,tree1=treeOf(f);
 const v2=archiveOf([...v1.records,record(150,'r'.repeat(140))]);
 await s.publish(request,'journal',v2,first.headSha);
 assert.equal(commitPosts(f).length,commitsBefore+1);
 assert.equal(changedPaths(tree1,treeOf(f)).filter(p=>p.startsWith('sync-v1/chunks/')).length,1);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,v2);
});

test('garbage collection keeps the newest generations and drops unreachable files',async()=>{
 const f=githubFixture(),s=createSyncServer(plainConfig,verify,f.fetcher);
 let head=null;
 const total=KEEP_GENERATIONS+2;
 for(let g=1;g<=total;g++){
  const value=archiveOf([record(g)],['gen'+g]);
  head=await s.publish(request,'journal',value,head?.headSha??null);
 }
 assert.equal(commitPosts(f).length,total); // still exactly one commit per save
 const tree=treeOf(f);
 const manifests=[...tree.keys()].filter(p=>p.startsWith('sync-v1/manifests/'));
 assert.equal(manifests.length,KEEP_GENERATIONS);
 const index=JSON.parse(f.files.get('sync-v1/generations.json').toString());
 assert.equal(index.devices.journal.length,KEEP_GENERATIONS);
 assert.equal(index.devices.journal[0],head.manifest);
 const latest=archiveOf([record(total)],['gen'+total]);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,latest);
});

test('legacy fixed-offset data stays readable and publishable without migration',async()=>{
 const f=githubFixture(),s=createSyncServer(keyConfig,verify,f.fetcher);
 // Hand-build the pre-change layout: 512KiB fixed-offset chunks, a manifest
 // and a head, exactly as the old writer produced them (here with encryption,
 // matching the current production state).
 const value=archiveOf(Array.from({length:200},(_,i)=>record(i+1,'日'.repeat(2900))));
 const bytes=bytesOf(value);assert.ok(bytes.length>CHUNK_BYTES);
 const key=keyConfig.key;
 const chunks=[];
 for(let i=0;i<bytes.length;i+=CHUNK_BYTES){
  const plain=bytes.subarray(i,i+CHUNK_BYTES);
  const iv=randomBytes(12),{createCipheriv}=await import('node:crypto');
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  const stored=Buffer.concat([iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
  const storedDigest=digest(stored);
  f.files.set(`sync-v1/chunks/${storedDigest}.bin`,stored);
  f.files.set(`sync-v1/aliases/${digest(plain)}.json`,Buffer.from(JSON.stringify({version:2,digest:storedDigest,bytes:stored.length,plainBytes:plain.length})));
  chunks.push({digest:digest(plain),bytes:plain.length});
 }
 const manifest={version:1,device:'journal',digest:digest(bytes),bytes:bytes.length,chunks};
 const manifestBytes=Buffer.from(JSON.stringify(manifest)),manifestKey=digest(manifestBytes);
 f.files.set(`sync-v1/manifests/${manifestKey}.json`,manifestBytes);
 f.files.set('sync-v1/heads/journal.json',Buffer.from(JSON.stringify({version:1,device:'journal',generation:7,manifest:manifestKey})));
 f.seedCommit();
 assert.deepEqual((await s.readDevice(request,'journal')).archive,value);
 // Publishing on top works, and the legacy generation's files are protected
 // because the head pointed at them when the new generation was written.
 const described=await s.describeDevice(request,'journal');
 const next=archiveOf([...value.records,record(201,'追加')]);
 await s.publish(request,'journal',next,described.headSha);
 assert.equal(JSON.parse(f.files.get('sync-v1/heads/journal.json').toString()).generation,8);
 assert.deepEqual((await s.readDevice(request,'journal')).archive,next);
 const tree=treeOf(f);
 assert.ok(tree.has(`sync-v1/manifests/${manifestKey}.json`));
 assert.ok([...tree.keys()].some(p=>p.startsWith('sync-v1/aliases/')));
});

test('CHUNK_RECORDS stays exported for the size guard',()=>{
 assert.equal(CHUNK_RECORDS,128);
 assert.ok(enc.encode('x').length===1);
});
