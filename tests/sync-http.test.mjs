import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {syncHandlers} from '../lib/sync-http.ts';
import {ownerConfig,sessionSubject,allowRequest,sameOrigin} from '../lib/sync-auth.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';
const key='synthetic-owner-connection-key-for-tests-only',hash=b=>createHash('sha256').update(b).digest('hex');
const env={SIZUKU_ORIGIN:'https://example.test',SIZUKU_SESSION_SECRET:'synthetic-session-secret-for-tests-1234567890',SIZUKU_OWNER_KEY_HASH:hash(key),SIZUKU_GITHUB_TOKEN:'synthetic-github-token',SIZUKU_GITHUB_OWNER:'owner',SIZUKU_DATA_REPO:'data'};
let ip=0;
function setup(){const f=githubFixture(),h=syncHandlers(env,f.fetcher),address=String(++ip);let cookie='';
 const req=(body,origin=env.SIZUKU_ORIGIN)=>new Request(env.SIZUKU_ORIGIN+'/api/sync',{method:'POST',headers:{origin,'Content-Type':'application/json',cookie,'x-forwarded-for':address},body:JSON.stringify(body)});
 const login=async()=>{const r=await h.session(req({key}));assert.equal(r.status,200);cookie=r.headers.get('set-cookie').split(';')[0];return r;};
 return {f,h,req,login,get cookie(){return cookie;}};
}
const archive={format:'sizuku-v1',records:[],tags:['合成']};
async function stage(x,value=archive){const bytes=Buffer.from(JSON.stringify(value)),chunks=[];for(let i=0;i<bytes.length;i+=512*1024){const chunk=bytes.subarray(i,i+512*1024),r=await x.h.sync(x.req({action:'stage',content:chunk.toString('base64')}));assert.equal(r.status,200);chunks.push(await r.json());}return {version:1,device:'synthetic-phone',digest:hash(bytes),bytes:bytes.length,chunks};}
test('unconfigured endpoints remain closed and do not access GitHub',async()=>{const f=githubFixture(),h=syncHandlers({},f.fetcher),request=new Request('https://example.test/api/sync');assert.equal((await h.status(request)).status,503);assert.equal((await h.sync(request)).status,503);assert.equal(f.calls.length,0);});
test('session needs a correct key, exact origin, encrypted HttpOnly cookie, and rejects tampering',async()=>{
 const x=setup();assert.equal((await x.h.session(x.req({key:'wrong'}))).status,401);assert.equal((await x.h.session(x.req({key},'https://evil.test'))).status,403);
 const r=await x.login(),cookie=r.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);assert.match(cookie,/Secure/);assert.ok(!cookie.includes(key));assert.ok(await sessionSubject(x.req({}),ownerConfig(env)));
 assert.equal(await sessionSubject(new Request(env.SIZUKU_ORIGIN,{headers:{cookie:x.cookie.slice(0,60)+(x.cookie[60]==='A'?'B':'A')+x.cookie.slice(61)}}),ownerConfig(env)),null);
 const changed={...ownerConfig(env),keyHash:hash('rotated')};assert.equal(await sessionSubject(x.req({}),changed),null);
 assert.equal(x.f.calls.length,0);
});
test('unauthenticated and cross-origin requests cannot read or write private data',async()=>{const x=setup();assert.equal((await x.h.sync(x.req({action:'devices'}))).status,401);await x.login();assert.equal((await x.h.sync(x.req({action:'devices'},'https://evil.test'))).status,403);assert.equal(x.f.calls.length,0);});
test('bounded upload, commit, description, chunk download and idempotent reconciliation',async()=>{
 const x=setup();await x.login();const snapshot=await stage(x),commit=await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}));assert.equal(commit.status,200);const saved=await commit.json();
 const repeat=await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}));assert.deepEqual(await repeat.json(),saved);
 const described=await(await x.h.sync(x.req({action:'snapshot',device:snapshot.device}))).json();assert.deepEqual(described.snapshot,snapshot);assert.equal(described.headSha,saved.headSha);
 const chunk=await x.h.sync(x.req({action:'chunk',digest:snapshot.chunks[0].digest}));assert.deepEqual(JSON.parse(await chunk.text()),archive);
 assert.deepEqual(await(await x.h.sync(x.req({action:'devices'}))).json(),{devices:['synthetic-phone']});
 for(const call of x.f.calls){assert.equal(call.init.redirect,'error');if(call.init.method==='PUT')assert.ok(Buffer.byteLength(call.init.body)<800*1024);}
});
test('multi-chunk Unicode uses bounded browser requests and validates before head publication',async()=>{
 const x=setup();await x.login();const value={...archive,records:Array.from({length:75},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,at:'2026-10-20T00:00:00Z',rating:3,ratingExplicit:true,note:'日'.repeat(3000),tags:[]}))};const snapshot=await stage(x,value);assert.ok(snapshot.chunks.length>1);
 const r=await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}));assert.equal(r.status,200);const bytes=Buffer.concat(snapshot.chunks.map(c=>x.f.files.get(`sync-v1/chunks/${c.digest}.bin`)));assert.deepEqual(JSON.parse(bytes),value);
});
test('invalid origin, path, oversized body and missing chunks never publish a head',async()=>{
 const x=setup();await x.login();assert.equal((await x.h.sync(x.req({action:'snapshot',device:'../escape'}))).status,400);
 assert.equal((await x.h.sync(x.req({action:'stage',content:'A'.repeat(810*1024)}))).status,413);
 const snapshot={version:1,device:'phone',digest:'0'.repeat(64),bytes:1,chunks:[{digest:'0'.repeat(64),bytes:1}]};assert.notEqual((await x.h.sync(x.req({action:'commit',snapshot,expectedHeadSha:null}))).status,200);assert.ok(![...x.f.files.keys()].some(k=>k.includes('/heads/')));
});
test('private repository check rejects public data repository before reading or mutating content',async()=>{const x=setup();await x.login();x.f.makePublic();assert.equal((await x.h.sync(x.req({action:'devices'}))).status,502);assert.equal(x.f.calls.length,1);assert.equal(x.f.files.size,0);});
test('logout expires cookie and configuration rejects insecure remote origin',async()=>{const x=setup();await x.login();const r=await x.h.logout(x.req({}));assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Max-Age=0/);assert.equal(ownerConfig({...env,SIZUKU_ORIGIN:'http://remote.test'}),null);});
test('supplemental login rate limit is bounded',()=>{const r=new Request('https://example.test',{headers:{'x-forwarded-for':'rate-limit-test'}});for(let i=0;i<10;i++)assert.equal(allowRequest(r,true,1000),true);assert.equal(allowRequest(r,true,1000),false);assert.equal(allowRequest(r,true,61000),true);});

test('normalized Node adapter URL uses the exact Host and Origin, never forwarded-host',()=>{const c=ownerConfig(env);assert.equal(sameOrigin(new Request('http://localhost:3020/api/sync',{headers:{host:'example.test',origin:env.SIZUKU_ORIGIN}}),c,true),true);assert.equal(sameOrigin(new Request('http://localhost/api/sync',{headers:{host:'evil.test',origin:env.SIZUKU_ORIGIN,'x-forwarded-host':'example.test'}}),c,true),false);});
