import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSyncServer} from '../lib/sync-server.ts';
import {syncHandlers} from '../lib/sync-http.ts';
import {githubFixture} from './helpers/sync-fixture.mjs';
const OLD_KEY=Buffer.from('0123456789abcdef0123456789abcdef'); // key the broken remote was written under
const NEW_KEY=Buffer.from('fedcba9876543210fedcba9876543210'); // replacement key the server now holds
const base={owner:'tndd',repo:'sizuku_storage',appOwner:'tndd',appRepo:'sizuku',branch:'main',token:'synthetic-test-token',ownerSubject:'owner-subject'};
const request=new Request('https://example.test/api/sync');
const verify=async()=>({subject:'owner-subject'});
const broken={format:'sizuku-v1',records:[],tags:['unreadable-old']};
const restored={format:'sizuku-v1',records:[],tags:['from-export']};
const digest=b=>createHash('sha256').update(b).digest('hex');
const origin='https://sizuku-six.vercel.app';
const env={VERCEL:'1',VERCEL_ENV:'production',SIZUKU_GITHUB_TOKEN:'synthetic-token',SIZUKU_SYNC_KEY:NEW_KEY.toString('base64')};
function handlers(f){const h=syncHandlers(env,f.fetcher);const req=body=>new Request(origin+'/api/sync',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});return {h,req};}

test('publish rebuilds a remote whose head the current keys cannot decrypt, guarded by the snapshot CAS',async()=>{
 const f=githubFixture();
 // The broken state: an archive at head, encrypted under a key the server
 // no longer holds, so chunk reads fail with integrity_error.
 await createSyncServer({...base,key:OLD_KEY},verify,f.fetcher).publish(request,'journal',broken,null);
 const brokenDigest=digest(Buffer.from(JSON.stringify(broken)));
 const {h,req}=handlers(f);
 const failedChunk=await h.sync(req({action:'chunk',digest:brokenDigest}));
 // The adapter reports the undecryptable chunk as a failure (integrity_error
 // has no dedicated client status, so the body carries the generic code).
 assert.equal(failedChunk.status,502);assert.equal((await failedChunk.json()).status,'sync_failed');
 const before=await (await h.sync(req({action:'snapshot'}))).json();
 const headBytesBefore=Buffer.from(f.files.get('sync-v1/heads/journal.json'));
 // CAS mismatches refuse without touching the remote: a foreign sha and a
 // null expectation both conflict while a head exists.
 for(const expectedHeadSha of ['0'.repeat(40),null]){
  const refused=await h.sync(req({action:'publish',archive:restored,expectedHeadSha}));
  assert.equal(refused.status,409);assert.equal((await refused.json()).status,'conflict');
  assert.deepEqual(Buffer.from(f.files.get('sync-v1/heads/journal.json')),headBytesBefore);
  assert.equal((await (await h.sync(req({action:'snapshot'}))).json()).headSha,before.headSha);
 }
 // With the snapshot-obtained headSha the publish lands as exactly one commit.
 const commitsBefore=f.commits.size;
 const landed=await h.sync(req({action:'publish',archive:restored,expectedHeadSha:before.headSha}));
 assert.equal(landed.status,200);const landedBody=await landed.json();
 assert.notEqual(landedBody.headSha,before.headSha);assert.equal(f.commits.size,commitsBefore+1);
 // The rebuilt archive reads back end to end through the chunk action,
 // decryption included, under the current key.
 const described=(await (await h.sync(req({action:'snapshot'}))).json());
 assert.equal(described.headSha,landedBody.headSha);assert.equal(described.snapshot.digest,digest(Buffer.from(JSON.stringify(restored))));
 const chunk=await h.sync(req({action:'chunk',digest:described.snapshot.chunks[0].digest}));
 assert.equal(chunk.status,200);assert.deepEqual(JSON.parse(await chunk.text()),restored);
 // And the self-check agrees the store is healthy again.
 const check=await (await h.sync(req({action:'check'}))).json();
 assert.equal(check.status,'ok');assert.equal(check.encryptedChunks,1);assert.equal(check.generation,2);
});

test('publish validates its request shape and the archive before touching the store',async()=>{
 const f=githubFixture();const {h,req}=handlers(f);
 const missing=await h.sync(req({action:'publish',archive:restored}));
 assert.equal(missing.status,400);assert.equal((await missing.json()).status,'invalid_request');
 const invalid=await h.sync(req({action:'publish',archive:{format:'nope'},expectedHeadSha:null}));
 assert.equal(invalid.status,400);assert.equal((await invalid.json()).status,'invalid_archive');
 assert.equal(f.files.size,0);
 // A first publish with a null expectation creates the head.
 const landed=await h.sync(req({action:'publish',archive:restored,expectedHeadSha:null}));
 assert.equal(landed.status,200);
 const described=(await (await h.sync(req({action:'snapshot'}))).json());
 assert.equal(described.snapshot.digest,digest(Buffer.from(JSON.stringify(restored))));
});
