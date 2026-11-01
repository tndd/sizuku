import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {syncHandlers} from '../lib/sync-http.ts';
import {syncConfig,sameOrigin} from '../lib/sync-auth.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const env={VERCEL:'1',VERCEL_ENV:'production',SIZUKU_GITHUB_TOKEN:'synthetic-token'};
const origin='https://sizuku-six.vercel.app';
function setup(){const f=githubFixture(),h=syncHandlers(env,f.fetcher);const req=(body,site=origin)=>new Request(origin+'/api/sync',{method:'POST',headers:{origin:site,'Content-Type':'application/json'},body:JSON.stringify(body)});return {f,h,req};}
const archive={format:'sizuku-v1',records:[],tags:['合成']};
async function stage(x,value=archive){const bytes=Buffer.from(JSON.stringify(value)),chunks=[];for(let i=0;i<bytes.length;i+=512*1024){const chunk=bytes.subarray(i,i+512*1024),r=await x.h.sync(x.req({action:'stage',content:chunk.toString('base64')}));assert.equal(r.status,200);chunks.push(await r.json());}return {version:1,device:'journal',digest:hash(bytes),bytes:bytes.length,chunks};}
test('token alone does not enable preview or arbitrary local deployments',async()=>{
 for(const config of [{},{SIZUKU_GITHUB_TOKEN:'test'},{...env,VERCEL_ENV:'preview'},{...env,VERCEL_ENV:'development'}]){const f=githubFixture(),h=syncHandlers(config,f.fetcher);assert.equal((await h.sync(new Request(origin+'/api/sync'))).status,503);assert.equal(f.calls.length,0);}
 assert.equal(syncConfig({...env,SIZUKU_DATA_REPO:'other'}).branch,'main');
 assert.equal(syncConfig({SIZUKU_GITHUB_TOKEN:'test',SIZUKU_LOCAL_ORIGIN:'http://evil.test'}),null);
 assert.ok(syncConfig({SIZUKU_GITHUB_TOKEN:'test',SIZUKU_LOCAL_ORIGIN:'http://127.0.0.1:3020'}));
});
test('platform-protected deployment needs no independent cookie or login secret',async()=>{const x=setup();const r=await x.h.status(new Request(origin+'/api/sync'));assert.deepEqual(await r.json(),{configured:true,repository:'tndd/sizuku_storage'});assert.equal((await x.h.sync(x.req({action:'snapshot'}))).status,200);});
test('cross-origin, missing Origin and spoofed host cannot reach GitHub',async()=>{
 const x=setup();for(const site of ['https://evil.test','https://other.sizuku-six.vercel.app',''])assert.equal((await x.h.sync(x.req({action:'snapshot'},site))).status,403);
 const config=syncConfig(env);assert.equal(sameOrigin(new Request('http://localhost/api/sync',{headers:{host:'sizuku-six.vercel.app',origin}}),config,true),true);assert.equal(sameOrigin(new Request(origin,{headers:{host:'evil.test',origin,'x-forwarded-host':'sizuku-six.vercel.app'}}),config,true),false);assert.equal(x.f.calls.length,0);
});
test('bounded stage, canonical commit, conditional read and idempotent retry',async()=>{
 const x=setup(),snapshot=await stage(x);const r=await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}));assert.equal(r.status,200);const saved=await r.json();
 assert.deepEqual(await(await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}))).json(),saved);
 const described=await(await x.h.sync(x.req({action:'snapshot'}))).json();assert.deepEqual(described.snapshot,snapshot);
 x.f.calls.length=0;assert.deepEqual(await(await x.h.sync(x.req({action:'snapshot',knownHeadSha:saved.headSha}))).json(),{unchanged:true,headSha:saved.headSha});assert.equal(x.f.calls.length,2);
 const chunk=await x.h.sync(x.req({action:'chunk',digest:snapshot.chunks[0].digest}));assert.deepEqual(JSON.parse(await chunk.text()),archive);
});
test('multi-chunk Unicode is verified and committed with one repository check',async()=>{
 const x=setup(),value={...archive,records:Array.from({length:75},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-20T00:00:00Z',rating:3,ratingExplicit:true,note:'日'.repeat(3000),tags:[]}))},snapshot=await stage(x,value);assert.ok(snapshot.chunks.length>1);x.f.calls.length=0;
 assert.equal((await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}))).status,200);assert.equal(x.f.calls.filter(c=>!c.url.includes('/contents/')).length,1);assert.deepEqual(JSON.parse(Buffer.concat(snapshot.chunks.map(c=>x.f.files.get(`sync-v1/chunks/${c.digest}.bin`))).toString()),value);
});
test('foreign heads, invalid paths, oversized and missing chunks never publish',async()=>{
 const x=setup();assert.equal((await x.h.sync(x.req({action:'snapshot',device:'../escape'}))).status,400);assert.equal((await x.h.sync(x.req({action:'stage',content:'A'.repeat(810*1024)}))).status,413);
 const snapshot={version:1,device:'other',digest:'0'.repeat(64),bytes:1,chunks:[{digest:'0'.repeat(64),bytes:1}]};assert.equal((await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}))).status,400);snapshot.device='journal';assert.notEqual((await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}))).status,200);assert.ok(![...x.f.files.keys()].some(k=>k.includes('/heads/')));
});
test('repository must stay private before every operation',async()=>{const x=setup();x.f.makePublic();assert.equal((await x.h.sync(x.req({action:'snapshot'}))).status,502);assert.equal(x.f.calls.length,1);assert.equal(x.f.files.size,0);});

test('GitHub repository permission failure has an actionable code and pasted token whitespace is trimmed',async()=>{
 const h=syncHandlers({...env,SIZUKU_GITHUB_TOKEN:'  synthetic-token\n'},async(_url,init)=>{assert.equal(init.headers.Authorization,'Bearer synthetic-token');return new Response('',{status:404});});
 const x=setup(),r=await h.sync(x.req({action:'snapshot'}));assert.equal(r.status,403);assert.equal((await r.json()).status,'repository_unavailable');
});
