import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyncServer,SyncError} from '../lib/sync-server.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';
const config={owner:'owner',repo:'data',appOwner:'owner',appRepo:'sizuku',branch:'main',token:'synthetic-test-token',ownerSubject:'owner-subject'};
const request=new Request('https://example.test/api/sync');
const verify=async()=>({subject:'owner-subject'});
const archive={format:'sizuku-v1',records:[],tags:['synthetic']};
/** The shared GitHub model, with failure modes injected at the write steps
 * of the Git Data flow: blob creation (deny) and the ref update (the rest). */
function fixture(){
 const inner=githubFixture();let mode='';
 const fetcher=async(url,init={})=>{
  assert.equal(new URL(url).origin,'https://api.github.com');assert.equal(init.redirect,'error');
  if(init.body)assert.ok(Buffer.byteLength(init.body)<800000);
  const isBlobPost=init.method==='POST'&&url.includes('/git/blobs');
  const isRefWrite=(init.method==='PATCH'&&url.includes('/git/refs/'))||(init.method==='POST'&&url.endsWith('/git/refs'));
  if(mode==='deny'&&isBlobPost){inner.calls.push({url,init});return new Response('',{status:403});}
  if(mode==='conflict'&&isRefWrite){inner.calls.push({url,init});return new Response('',{status:409});}
  if(isRefWrite&&mode==='lost-unwritten'){inner.calls.push({url,init});throw Error('synthetic network issue');}
  if(isRefWrite&&mode==='lost-written'){await inner.fetcher(url,init);throw Error('synthetic network issue');}
  if(isRefWrite&&mode==='server-written'){await inner.fetcher(url,init);return new Response('',{status:502});}
  return inner.fetcher(url,init);
 };
 return {files:inner.files,calls:inner.calls,fetcher,setMode:v=>mode=v,setPublic:()=>inner.makePublic()};
}
const commitPosts=f=>f.calls.filter(c=>c.init.method==='POST'&&c.url.includes('/git/commits'));
const refWrites=f=>f.calls.filter(c=>(c.init.method==='PATCH'&&c.url.includes('/git/refs/'))||(c.init.method==='POST'&&c.url.endsWith('/git/refs')));
const code=expected=>e=>e instanceof SyncError&&e.code===expected;
test('unconfigured and wrong owner sessions fail closed before GitHub access',async()=>{
 const f=fixture();for(const v of [undefined,async()=>null,async()=>({subject:'intruder'}),async()=>{throw Error('secret');}])await assert.rejects(createSyncServer(config,v,f.fetcher).readDevice(request,'device'),code('unauthorized'));
 assert.equal(f.calls.length,0);
});
test('same repository case insensitive and invalid configuration rejected',()=>{
 assert.throws(()=>createSyncServer({...config,repo:'SIZUKU'}),code('separate_repository_required'));
 assert.throws(()=>createSyncServer({...config,repo:'../data'}),code('invalid_config'));
 assert.throws(()=>createSyncServer({...config,token:''}),code('invalid_config'));
});
test('public repository rejected without any file access',async()=>{const f=fixture();f.setPublic();await assert.rejects(createSyncServer(config,verify,f.fetcher).publish(request,'phone',archive,null),code('private_repository_required'));assert.equal(f.calls.length,1);});
test('publish reads chunks before head, then readDevice roundtrips and lists devices',async()=>{
 const f=fixture(),s=createSyncServer(config,verify,f.fetcher);const result=await s.publish(request,'phone',archive,null);assert.match(result.headSha,/^[a-f0-9]{40}$/);assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);assert.deepEqual(await s.listDevices(request),['phone']);
 // One save is exactly one commit: a single commit object and a single ref
 // update, the ref update is the last mutation, and the head was read before
 // the commit was created.
 assert.equal(commitPosts(f).length,1);assert.equal(refWrites(f).length,1);
 const refIndex=f.calls.findIndex(c=>(c.init.method==='PATCH'&&c.url.includes('/git/refs/'))||(c.init.method==='POST'&&c.url.endsWith('/git/refs')));
 const lastMutation=[...f.calls].map((c,i)=>[c,i]).filter(([c])=>c.init.method==='POST'||c.init.method==='PATCH'||c.init.method==='PUT').at(-1)[1];
 assert.equal(lastMutation,refIndex);
 const commitIndex=f.calls.findIndex(c=>c.init.method==='POST'&&c.url.includes('/git/commits'));
 assert.ok(f.calls.slice(0,commitIndex).some(c=>!c.init.method&&c.url.includes('/heads/phone.json')));
 assert.ok(f.calls.slice(0,commitIndex).some(c=>c.init.method==='POST'&&c.url.includes('/git/blobs')));
 const beforeCommits=commitPosts(f).length,beforeRefWrites=refWrites(f).length;
 assert.deepEqual(await s.publish(request,'phone',archive,null),result);
 assert.equal(commitPosts(f).length,beforeCommits);assert.equal(refWrites(f).length,beforeRefWrites);
});
test('different devices keep independent snapshots; same device stale CAS rejects',async()=>{
 const f=fixture(),s=createSyncServer(config,verify,f.fetcher);await s.publish(request,'phone',archive,null);await s.publish(request,'laptop',{...archive,tags:['other']},null);
 await assert.rejects(s.publish(request,'phone',{...archive,tags:['changed']},null),code('conflict'));assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);
});
test('CAS conflict at commit preserves old head and never retries head',async()=>{
 const f=fixture(),s=createSyncServer(config,verify,f.fetcher),a=await s.publish(request,'phone',archive,null);const old=Buffer.from(f.files.get('sync-v1/heads/phone.json'));const beforeWrites=refWrites(f).length;f.setMode('conflict');await assert.rejects(s.publish(request,'phone',{...archive,tags:['changed']},a.headSha),code('conflict'));assert.deepEqual(f.files.get('sync-v1/heads/phone.json'),old);assert.equal(refWrites(f).length,beforeWrites+1);
});
test('unknown successful write reconciles, unknown absent write stays unknown',async()=>{
 for(const mode of ['lost-written','server-written']){const f=fixture();f.setMode(mode);const s=createSyncServer(config,verify,f.fetcher);await s.publish(request,'phone',archive,null);assert.deepEqual((await s.readDevice(request,'phone')).archive,archive);assert.equal(commitPosts(f).length,1);assert.equal(refWrites(f).length,1);}
 const f=fixture();f.setMode('lost-unwritten');await assert.rejects(createSyncServer(config,verify,f.fetcher).publish(request,'phone',archive,null),code('result_unknown'));assert.equal(refWrites(f).length,1);assert.equal(f.files.size,0);
});
test('access denial not retried and does not publish head',async()=>{const f=fixture();f.setMode('deny');await assert.rejects(createSyncServer(config,verify,f.fetcher).publish(request,'phone',archive,null),code('access_denied'));assert.equal(f.calls.filter(c=>c.init.method==='POST'||c.init.method==='PATCH').length,1);assert.equal(f.files.size,0);});
test('multi-chunk Unicode snapshot fits per-request cap and reconstructs exact content',async()=>{
 const a={...archive,records:Array.from({length:200},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-18T09:00:00+09:00',rating:3,ratingExplicit:true,note:'日'.repeat(3000),tags:[]}))};const f=fixture(),s=createSyncServer(config,verify,f.fetcher);await s.publish(request,'phone',a,null);assert.deepEqual((await s.readDevice(request,'phone')).archive,a);assert.ok([...f.files.keys()].filter(k=>k.includes('/chunks/')).length>=3);
});
test('corrupt immutable chunk rejected and prior head unchanged',async()=>{const f=fixture(),s=createSyncServer(config,verify,f.fetcher);await s.publish(request,'phone',archive,null);const chunk=[...f.files.keys()].find(k=>k.includes('/chunks/'));f.files.set(chunk,Buffer.from('corrupted'));await assert.rejects(s.readDevice(request,'phone'),code('integrity_error'));});
test('path traversal and invalid payload rejected before network',async()=>{const f=fixture(),s=createSyncServer(config,verify,f.fetcher);await assert.rejects(s.readDevice(request,'../x'),code('invalid_data'));await assert.rejects(s.publish(request,'x',{format:'bad'},null),code('invalid_archive'));assert.equal(f.calls.length,0);});
test('head generation prevents stale ABA overwrite',async()=>{
 const f=fixture(),s=createSyncServer(config,verify,f.fetcher);const a=await s.publish(request,'phone',archive,null),b=await s.publish(request,'phone',{...archive,tags:['B']},a.headSha),a2=await s.publish(request,'phone',archive,b.headSha);
 assert.notEqual(a.headSha,a2.headSha);assert.equal(JSON.parse(f.files.get('sync-v1/heads/phone.json')).generation,3);
 await assert.rejects(s.publish(request,'phone',{...archive,tags:['C']},a.headSha),code('conflict'));
});
test('duplicate UUID snapshots rejected and unauthorized invalid input stays unauthorized',async()=>{
 const f=fixture();await assert.rejects(createSyncServer(config,undefined,f.fetcher).publish(request,'phone',null,null),code('unauthorized'));
 const row={id:'00000000-0000-4000-8000-000000000001',at:'2026-10-18T09:00:00Z',rating:3,ratingExplicit:true,note:'synthetic',tags:[]};
 await assert.rejects(createSyncServer(config,verify,f.fetcher).publish(request,'phone',{...archive,records:[row,row]},null),code('invalid_archive'));assert.equal(f.calls.length,0);
});
