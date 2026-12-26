/** Node/server ONLY. HTTP access is guarded by Vercel Deployment Protection and exact-origin checks.
 * No credentials are read from requests; callers supply server configuration only.
 * Reads use the GitHub Contents API. Writes use the Git Data API: chunks are
 * staged as unreferenced blobs (no commit), and a save lands as exactly one
 * commit built from the branch tree plus the changed files, so one save is
 * one commit no matter how many chunks it touches.
 * GitHub contracts: https://docs.github.com/en/rest/repos/contents
 * https://docs.github.com/en/rest/git
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { validateArchive, type Archive } from './model.ts';
import { chunkArchiveBytes, CHUNK_BYTES } from './sync-chunks.ts';

export { CHUNK_BYTES };
export const SNAPSHOT_BYTES = 16 * 1024 * 1024;
/** Stored form of an encrypted chunk written before key versioning:
 * 12-byte IV + ciphertext + 16-byte GCM tag. */
export const LEGACY_ENCRYPTION_OVERHEAD = 28;
/** Stored form of a versioned encrypted chunk: a 1-byte key version, then
 * the legacy body (12-byte IV + ciphertext + 16-byte GCM tag). The version
 * byte is what lets a later key replacement keep older chunks readable. */
export const ENCRYPTION_OVERHEAD = LEGACY_ENCRYPTION_OVERHEAD + 1;
export const STORED_CHUNK_BYTES = CHUNK_BYTES + ENCRYPTION_OVERHEAD;
/** Snapshot generations whose chunks/manifests survive the garbage sweep.
 * Every generation is a complete snapshot, so ten generations is days of
 * rollback at the observed save pace; anything older stays recoverable from
 * the data repository's own git history and the on-device copy. */
export const KEEP_GENERATIONS = 10;
const GENERATIONS_PATH = 'sync-v1/generations.json';
const MAX_JSON_BYTES = 1024 * 1024;
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const sha = z.string().regex(/^[a-f0-9]{40}$/);
export const Manifest = z.object({version:z.literal(1),device:id,digest:hash,bytes:z.number().int().min(1).max(SNAPSHOT_BYTES),chunks:z.array(z.object({digest:hash,bytes:z.number().int().min(1).max(CHUNK_BYTES)}).strict()).min(1).max(512)}).strict();
export type SnapshotManifest = z.infer<typeof Manifest>;
const Head = z.object({version:z.literal(1),device:id,manifest:hash,generation:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)}).strict();
/** Version 2 marks an encrypted chunk: the alias named by the plaintext digest
 * points at the stored chunk, which is addressed by its ciphertext digest.
 * Chunks without an alias are the legacy version 1 (plaintext) form. */
const ChunkAlias = z.object({version:z.literal(2),digest:hash,bytes:z.number().int().min(1).max(STORED_CHUNK_BYTES),plainBytes:z.number().int().min(1).max(CHUNK_BYTES)}).strict();
/** A chunk staged as Git blobs but not yet committed. The commit step either
 * finds the chunk in the branch tree or consumes one of these references. */
export type StagedChunk = {
  plainDigest: string;
  chunkPath: string;
  chunkBlob: string;
  aliasPath?: string;
  aliasBlob?: string;
};
export class SyncError extends Error {
  code:string;
  constructor(code:string) { super(code); this.name='SyncError'; this.code=code; }
}
/** Encryption keys the server holds: the current key — whose version byte
 * every newly written chunk envelope carries — plus the previous keys kept
 * only for reading older chunks. A bare `key` in SyncConfig is the
 * pre-versioning form and means "current key at version 1, no previous
 * keys", so existing configurations keep working unchanged. */
export type SyncKeys = {currentVersion:number; current:Buffer; previous?:ReadonlyArray<{version:number; key:Buffer}>};
export type SyncConfig = {owner:string; repo:string; appOwner:string; appRepo:string; branch:string; token:string; ownerSubject:string; key?:Buffer|null; keys?:SyncKeys|null};
/** Server-owned access boundary only. Never return request headers as a subject. */
export type SessionVerifier = (request:Request)=>Promise<{subject:string}|null>;
export const unconfiguredSessionVerifier:SessionVerifier = async()=>null;
const digest = (b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const gitDigest = (b:Uint8Array)=>createHash('sha1').update(`blob ${b.byteLength}\0`).update(b).digest('hex');
const fail=(code:string):never=>{throw new SyncError(code);};
const encode=(value:unknown)=>Buffer.from(JSON.stringify(value));
function parse<T>(schema:z.ZodType<T>,value:unknown):T { const r=schema.safeParse(value); return r.success?r.data:fail('invalid_data'); }
const isSha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);

export function createSyncServer(config:SyncConfig, verify:SessionVerifier=unconfiguredSessionVerifier, fetcher:typeof fetch=fetch) {
  if(typeof window!=='undefined') fail('server_only');
  config=Object.freeze({...config});
  for(const s of [config.owner,config.repo,config.appOwner,config.appRepo]) if(!/^[a-zA-Z0-9_.-]{1,100}$/.test(s)||s==='.'||s==='..') fail('invalid_config');
  if(`${config.owner}/${config.repo}`.toLowerCase()===`${config.appOwner}/${config.appRepo}`.toLowerCase()) fail('separate_repository_required');
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(config.branch)||!config.token||!config.ownerSubject) fail('invalid_config');
  type KeySet={currentVersion:number;current:Buffer;byVersion:Map<number,Buffer>};
  const keySet:KeySet|null=(()=>{
    let currentVersion=1,current:Buffer|null=null;const previous=new Map<number,Buffer>();
    if(config.keys){currentVersion=config.keys.currentVersion;current=config.keys.current;for(const p of config.keys.previous??[])previous.set(p.version,p.key);}
    else if(config.key)current=config.key;
    if(current===null)return null;
    const validKey=(k:unknown):k is Buffer=>Buffer.isBuffer(k)&&k.length===32;
    const validVersion=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=255;
    if(!validVersion(currentVersion)||!validKey(current))fail('invalid_config');
    for(const [v,k] of previous)if(v===currentVersion||!validVersion(v)||!validKey(k))fail('invalid_config');
    return {currentVersion,current,byVersion:new Map<number,Buffer>([[currentVersion,current],...previous])};
  })();
  const base=`https://api.github.com/repos/${config.owner}/${config.repo}`;
  async function api(path:string,init:RequestInit={}) {
    try {return await fetcher(base+path,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:`Bearer ${config.token}`,'Content-Type':'application/json'}});}
    catch {return fail('transport_unknown');}
  }
  async function json(r:Response,maxBytes:number=MAX_JSON_BYTES) {
    if(!r.body) return fail('invalid_response');
    const reader=r.body.getReader();const parts:Uint8Array[]=[];let n=0;
    try {for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>maxBytes){await reader.cancel();return fail('response_too_large');}parts.push(x.value);}}
    catch(e){if(e instanceof SyncError)throw e;return fail('transport_unknown');}
    try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return fail('invalid_response');}
  }
  function status(r:Response) {if(r.status===401||r.status===403)fail('access_denied');if(!r.ok)fail('upstream_error');}
  async function authenticate(request:Request) {
    let session;try{session=await verify(request);}catch{return fail('unauthorized');}
    if(!session||session.subject!==config.ownerSubject)fail('unauthorized');
  }
  async function privateRepository() {
    const r=await api('');if(r.status===404)fail('repository_unavailable');status(r);const repo=await json(r);
    if(repo.private!==true||typeof repo.full_name!=='string'||repo.full_name.toLowerCase()!==`${config.owner}/${config.repo}`.toLowerCase())fail('private_repository_required');
  }
  async function authorize(request:Request){await authenticate(request);await privateRepository();}
  function archiveData(value:unknown){try{const a=validateArchive(value);if(new Set(a.records.map(r=>r.id)).size!==a.records.length)fail('invalid_archive');return a;}catch{return fail('invalid_archive');}}
  const contentURL=(path:string)=>`/contents/${path}?ref=${encodeURIComponent(config.branch)}`;
  async function read(path:string,maxBytes:number=CHUNK_BYTES):Promise<{bytes:Buffer;sha:string}|null> {
    const r=await api(contentURL(path));if(r.status===404)return null;status(r);const v=await json(r);
    if(v.type!=='file'||v.encoding!=='base64'||typeof v.content!=='string'||!Number.isInteger(v.size)||v.size>maxBytes||v.size<1)fail('invalid_data');
    const normalized=v.content.replace(/\n/g,'');if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(normalized))fail('invalid_data');
    const bytes=Buffer.from(normalized,'base64');const s=parse(sha,v.sha);
    if(bytes.length!==v.size||gitDigest(bytes)!==s)fail('integrity_error');return {bytes,sha:s};
  }
  function decode(bytes:Buffer){try{return JSON.parse(bytes.toString('utf8'));}catch{return fail('invalid_data');}}

  /* ---- Git Data API: the write path. Blobs and trees are unreferenced
   * objects; only the final ref update makes a save visible, atomically. */
  async function refCommit():Promise<string|null> {
    const r=await api(`/git/ref/heads/${config.branch}`);
    if(r.status===404)return null;status(r);const v=await json(r);
    if(!isSha(v?.object?.sha))fail('invalid_response');return v.object.sha;
  }
  type TreeState={commitSha:string|null;treeSha:string|null;entries:Map<string,string>};
  let treeCache:TreeState|null=null;
  async function loadTree():Promise<TreeState> {
    if(treeCache)return treeCache;
    const commitSha=await refCommit();
    if(!commitSha){treeCache={commitSha:null,treeSha:null,entries:new Map()};return treeCache;}
    const cr=await api(`/git/commits/${commitSha}`);status(cr);const cv=await json(cr);
    if(!isSha(cv?.tree?.sha))fail('invalid_response');
    const tr=await api(`/git/trees/${cv.tree.sha}?recursive=1`);status(tr);const tv=await json(tr,8*MAX_JSON_BYTES);
    if(tv?.truncated)fail('response_too_large');
    const entries=new Map<string,string>();
    for(const e of Array.isArray(tv?.tree)?tv.tree:[]){if(e?.type==='blob'&&typeof e.path==='string'&&isSha(e.sha))entries.set(e.path,e.sha);}
    treeCache={commitSha,treeSha:cv.tree.sha,entries};return treeCache;
  }
  async function getBlob(blobSha:string):Promise<Buffer> {
    const r=await api(`/git/blobs/${blobSha}`);status(r);const v=await json(r,4*MAX_JSON_BYTES);
    if(v?.encoding!=='base64'||typeof v.content!=='string')fail('invalid_response');
    const bytes=Buffer.from(v.content.replace(/\n/g,''),'base64');
    if(gitDigest(bytes)!==blobSha)fail('integrity_error');return bytes;
  }
  async function createBlob(bytes:Buffer):Promise<string> {
    const want=gitDigest(bytes);
    let r:Response;
    try {r=await api('/git/blobs',{method:'POST',body:JSON.stringify({content:bytes.toString('base64'),encoding:'base64'})});}
    catch(e){
      if(e instanceof SyncError&&e.code==='transport_unknown'){
        // Blob creation is content-addressed: a lost response is reconciled
        // by reading the blob back under its locally computable address.
        const back=await getBlob(want).catch(()=>null);if(back&&back.equals(bytes))return want;
      }
      throw e;
    }
    status(r);const v=await json(r);
    if(v?.sha!==want)fail('invalid_response');return want;
  }
  async function createTree(baseTree:string|null,entries:Array<{path:string;sha:string|null}>):Promise<string> {
    const r=await api('/git/trees',{method:'POST',body:JSON.stringify({...(baseTree?{base_tree:baseTree}:{}) ,tree:entries.map(e=>({path:e.path,mode:'100644',type:'blob',sha:e.sha}))})});
    status(r);const v=await json(r);if(!isSha(v?.sha))fail('invalid_response');return v.sha;
  }
  async function createCommit(treeSha:string,parents:string[]):Promise<string> {
    const r=await api('/git/commits',{method:'POST',body:JSON.stringify({message:'Save private journal snapshot',tree:treeSha,parents})});
    status(r);const v=await json(r);if(!isSha(v?.sha))fail('invalid_response');return v.sha;
  }
  async function updateRef(commitSha:string,priorCommitSha:string|null):Promise<void> {
    // The ref update is the one atomic mutation. A lost or 5xx response is
    // reconciled with a single read, exactly like the old Contents PUT:
    // applied -> success, untouched -> result_unknown, moved -> conflict.
    const reconcile=async():(Promise<'applied'|'absent'|'moved'>)=>{
      const now=await refCommit().catch(()=>null);
      if(now===commitSha)return 'applied';if(now===priorCommitSha)return 'absent';return 'moved';
    };
    let r:Response;
    try {
      r=priorCommitSha===null
        ?await api('/git/refs',{method:'POST',body:JSON.stringify({ref:`refs/heads/${config.branch}`,sha:commitSha})})
        :await api(`/git/refs/heads/${config.branch}`,{method:'PATCH',body:JSON.stringify({sha:commitSha,force:false})});
    } catch(e) {
      if(e instanceof SyncError&&e.code==='transport_unknown'){const s=await reconcile();if(s==='applied')return;if(s==='moved')fail('conflict');fail('result_unknown');}
      throw e;
    }
    if(r.status===401||r.status===403)fail('access_denied');
    if(r.status===409||r.status===422){const s=await reconcile();if(s==='applied')return;fail('conflict');}
    if(r.status>=500){const s=await reconcile();if(s==='applied')return;if(s==='moved')fail('conflict');fail('result_unknown');}
    status(r);
    const now=await refCommit();if(now!==commitSha){if(now===priorCommitSha)fail('result_unknown');fail('conflict');}
  }

  /** At-rest chunk store. Without a key a chunk is stored verbatim under its
   * plaintext digest (version 1). With a key the stored bytes are
   * key version || IV || AES-256-GCM ciphertext || tag under the ciphertext
   * digest (chunks stored before key versioning lack the version byte), and
   * a version 2 alias named by the plaintext digest points at them, so every
   * client-visible digest stays the plaintext one. Staging only creates
   * blobs; the files appear when the save's single commit lands. */
  function encryptChunk(plain:Buffer):Buffer {
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',keySet!.current,iv);
    return Buffer.concat([Buffer.from([keySet!.currentVersion]),iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
  }
  function gcmDecrypt(key:Buffer,iv:Buffer,body:Buffer,tag:Buffer):Buffer {
    const decipher=createDecipheriv('aes-256-gcm',key,iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body),decipher.final()]);
  }
  /** Decrypt a stored chunk. The caller knows the plaintext length (from the
   * chunk's alias), so the envelope form is determined exactly, never by
   * sniffing bytes: overhead 29 is the versioned form, whose first byte names
   * the key; overhead 28 is the legacy form with no version byte. Legacy
   * chunks were written by the pre-versioning key, which operators keep
   * registered as version 1; they are tried against the registered keys —
   * version 1 first, then the current key, then the rest — because a legacy
   * envelope cannot say which key wrote it, and the GCM tag admits exactly
   * one. Anything else is an integrity error, as is a versioned envelope
   * naming a key the server no longer holds. */
  function decryptChunk(stored:Buffer,plainBytes:number):Buffer {
    if(!keySet)fail('integrity_error');
    const overhead=stored.length-plainBytes;
    if(overhead===ENCRYPTION_OVERHEAD){
      const key=keySet!.byVersion.get(stored[0]);
      if(!key)return fail('integrity_error');
      try {return gcmDecrypt(key,stored.subarray(1,13),stored.subarray(13,stored.length-16),stored.subarray(stored.length-16));}
      catch {return fail('integrity_error');}
    }
    if(overhead===LEGACY_ENCRYPTION_OVERHEAD){
      const candidates:Buffer[]=[],seen=new Set<Buffer>();
      for(const k of [keySet!.byVersion.get(1),keySet!.current,...keySet!.byVersion.values()])if(k&&!seen.has(k)){seen.add(k);candidates.push(k);}
      for(const key of candidates){
        try {return gcmDecrypt(key,stored.subarray(0,12),stored.subarray(12,stored.length-16),stored.subarray(stored.length-16));}
        catch {/* not the key that wrote this chunk */}
      }
      return fail('integrity_error');
    }
    return fail('integrity_error');
  }
  const stagedLocal=new Map<string,StagedChunk>();
  /** Stage one chunk's blobs. Returns null when the chunk is already stored
   * in the branch tree (verified, never rewritten). */
  async function stageInto(plain:Buffer):Promise<StagedChunk|null> {
    const tree=await loadTree();
    const plainDigest=digest(plain);
    if(!keySet){
      const path=`sync-v1/chunks/${plainDigest}.bin`;
      if(tree.entries.has(path)){
        const old=await read(path);if(!old||!old.bytes.equals(plain))fail('integrity_error');return null;
      }
      const ref:StagedChunk={plainDigest,chunkPath:path,chunkBlob:await createBlob(plain)};
      stagedLocal.set(plainDigest,ref);return ref;
    }
    const aliasPath=`sync-v1/aliases/${plainDigest}.json`;
    if(tree.entries.has(aliasPath)){
      // Re-staging an already stored chunk verifies it by decryption instead
      // of re-encrypting: a fresh random IV would mint a different ciphertext
      // and the alias would disagree with its own earlier bytes.
      const back=await fetchChunk(plainDigest);if(!back.equals(plain))fail('integrity_error');return null;
    }
    const stored=encryptChunk(plain);
    const chunkPath=`sync-v1/chunks/${digest(stored)}.bin`;
    const chunkBlob=await createBlob(stored);
    const aliasBytes=encode({version:2,digest:digest(stored),bytes:stored.length,plainBytes:plain.length});
    const aliasBlob=await createBlob(aliasBytes);
    const ref:StagedChunk={plainDigest,chunkPath,chunkBlob,aliasPath,aliasBlob};
    stagedLocal.set(plainDigest,ref);return ref;
  }
  async function resolveStaged(ref:StagedChunk):Promise<Buffer> {
    const stored=await getBlob(ref.chunkBlob);
    if(ref.aliasPath){
      if(!keySet)fail('integrity_error');
      const alias=parse(ChunkAlias,decode(await getBlob(ref.aliasBlob??fail('integrity_error'))));
      if(ref.chunkPath!==`sync-v1/chunks/${alias.digest}.bin`||digest(stored)!==alias.digest||stored.length!==alias.bytes)fail('integrity_error');
      const plain=decryptChunk(stored,alias.plainBytes);
      if(plain.length!==alias.plainBytes||digest(plain)!==ref.plainDigest)fail('integrity_error');
      return plain;
    }
    if(ref.chunkPath!==`sync-v1/chunks/${ref.plainDigest}.bin`||digest(stored)!==ref.plainDigest)fail('integrity_error');
    return stored;
  }
  function validRef(ref:StagedChunk):boolean {
    if(!ref||typeof ref!=='object'||!hash.safeParse(ref.plainDigest).success||!isSha(ref.chunkBlob))return false;
    if(ref.aliasPath||ref.aliasBlob){
      return keySet!==null&&ref.aliasPath===`sync-v1/aliases/${ref.plainDigest}.json`&&isSha(ref.aliasBlob);
    }
    return ref.chunkPath===`sync-v1/chunks/${ref.plainDigest}.bin`;
  }
  async function fetchChunk(plainDigest:string):Promise<Buffer> {
    const a=await read(`sync-v1/aliases/${plainDigest}.json`);
    if(a){
      if(!keySet)fail('integrity_error');
      const alias=parse(ChunkAlias,decode(a.bytes));
      const stored=await read(`sync-v1/chunks/${alias.digest}.bin`,STORED_CHUNK_BYTES);
      if(!stored||stored.bytes.length!==alias.bytes||digest(stored.bytes)!==alias.digest)fail('integrity_error');
      const plain=decryptChunk(stored!.bytes,alias.plainBytes);
      if(plain.length!==alias.plainBytes||digest(plain)!==plainDigest)fail('integrity_error');
      return plain;
    }
    const part=await read(`sync-v1/chunks/${plainDigest}.bin`);
    if(!part||digest(part.bytes)!==plainDigest)fail('integrity_error');
    return part!.bytes;
  }
  const headPath=(device:string)=>`sync-v1/heads/${parse(id,device)}.json`;
  async function readSnapshot(device:string) {
    const h=await read(headPath(device));if(!h)return null;const head=parse(Head,decode(h.bytes));if(head.device!==device)fail('integrity_error');
    const m=await read(`sync-v1/manifests/${head.manifest}.json`);if(!m||digest(m.bytes)!==head.manifest)fail('integrity_error');const manifest=parse(Manifest,decode(m!.bytes));if(manifest.device!==device||manifest.chunks.reduce((n,c)=>n+c.bytes,0)!==manifest.bytes)fail('integrity_error');
    const chunks:Buffer[]=[];for(const c of manifest.chunks){const part=await fetchChunk(c.digest);if(part.length!==c.bytes)fail('integrity_error');chunks.push(part);}
    const full=Buffer.concat(chunks);if(full.length!==manifest.bytes||digest(full)!==manifest.digest)fail('integrity_error');
    const archive:Archive=archiveData(decode(full));return {archive,headSha:h.sha,manifest:head.manifest};
  }
  type Generations={version:1;devices:Record<string,string[]>};
  async function readGenerations(tree:TreeState):Promise<Generations> {
    const empty:Generations={version:1,devices:{}};
    const blobSha=tree.entries.get(GENERATIONS_PATH);if(!blobSha)return empty;
    try {
      const v=JSON.parse((await getBlob(blobSha)).toString('utf8')) as Generations;
      if(!v||v.version!==1||typeof v.devices!=='object'||v.devices===null)return empty;
      const devices:Record<string,string[]>={};
      for(const [device,list] of Object.entries(v.devices)){
        if(!id.safeParse(device).success||!Array.isArray(list))continue;
        devices[device]=list.filter((d):d is string=>typeof d==='string'&&hash.safeParse(d).success).slice(0,KEEP_GENERATIONS);
      }
      return {version:1,devices};
    } catch {return empty;}
  }
  /** Land a verified snapshot as exactly one commit: the staged chunk files,
   * the manifest, the generations index, the head pointer, and the garbage
   * sweep of chunks/manifests no longer reachable from the kept generations
   * or any device's current head — all in a single tree update. */
  async function commitPublish(device:string,manifest:SnapshotManifest,expectedHeadSha:string|null,staged:Map<string,StagedChunk|null>):Promise<{headSha:string;manifest:string}> {
    const manifestBytes=encode(manifest),manifestKey=digest(manifestBytes);
    const tree=await loadTree();
    const headP=headPath(device);
    const current=await read(headP);
    const prior=current?parse(Head,decode(current.bytes)):null;
    if(prior&&prior.device!==device)fail('integrity_error');
    if(prior?.manifest===manifestKey){
      if(!tree.entries.has(`sync-v1/manifests/${manifestKey}.json`))fail('integrity_error');
      return {headSha:current!.sha,manifest:manifestKey};
    }
    if((current?.sha??null)!==expectedHeadSha)fail('conflict');
    const generation=(prior?.generation??0)+1;
    if(!Number.isSafeInteger(generation))fail('generation_limit');
    const entries:Array<{path:string;sha:string|null}>=[];
    const writePaths=new Set<string>();
    const put=(path:string,blobSha:string)=>{entries.push({path,sha:blobSha});writePaths.add(path);};
    for(const ref of staged.values()){
      if(!ref)continue;
      if(tree.entries.get(ref.chunkPath)!==ref.chunkBlob)put(ref.chunkPath,ref.chunkBlob);
      if(ref.aliasPath&&ref.aliasBlob&&tree.entries.get(ref.aliasPath)!==ref.aliasBlob)put(ref.aliasPath,ref.aliasBlob);
    }
    if(!tree.entries.has(`sync-v1/manifests/${manifestKey}.json`))put(`sync-v1/manifests/${manifestKey}.json`,await createBlob(manifestBytes));
    const index=await readGenerations(tree);
    const devices={...index.devices,[device]:[manifestKey,...(index.devices[device]??[]).filter(d=>d!==manifestKey)].slice(0,KEEP_GENERATIONS)};
    const indexBytes=encode({version:1,devices});
    if(tree.entries.get(GENERATIONS_PATH)!==gitDigest(indexBytes))put(GENERATIONS_PATH,await createBlob(indexBytes));
    // Garbage sweep: keep every chunk/alias/manifest reachable from the kept
    // generations or from any device's current head; delete the rest from
    // the tree in this same commit (git history still retains them).
    // If any read fails transiently (timeout, 5xx, rate limit), skip the
    // deletion sweep for this commit so live objects are never dropped.
    let gcSafe=true;
    const protectedManifests=new Set<string>([manifestKey]);
    for(const list of Object.values(devices))for(const d of list)protectedManifests.add(d);
    for(const p of tree.entries.keys()){
      if(!p.startsWith('sync-v1/heads/')||!p.endsWith('.json'))continue;
      let h:Awaited<ReturnType<typeof read>>;
      try{h=await read(p);}catch{gcSafe=false;break;}
      if(h){try{protectedManifests.add(parse(Head,decode(h.bytes)).manifest);}catch{/* an unreadable foreign head protects nothing extra */}}
    }
    const protectedPaths=new Set<string>();
    if(gcSafe){
      for(const d of protectedManifests){
        protectedPaths.add(`sync-v1/manifests/${d}.json`);
        let m:Awaited<ReturnType<typeof read>>;
        try{m=await read(`sync-v1/manifests/${d}.json`);}catch{gcSafe=false;break;}
        if(!m)continue;
        let man:SnapshotManifest;try{man=parse(Manifest,decode(m.bytes));}catch{continue;}
        for(const c of man.chunks){
          protectedPaths.add(`sync-v1/chunks/${c.digest}.bin`);
          protectedPaths.add(`sync-v1/aliases/${c.digest}.json`);
          let a:Awaited<ReturnType<typeof read>>;
          try{a=await read(`sync-v1/aliases/${c.digest}.json`);}catch{gcSafe=false;break;}
          if(a){try{protectedPaths.add(`sync-v1/chunks/${parse(ChunkAlias,decode(a.bytes)).digest}.bin`);}catch{/* not an encrypted chunk */}}
        }
        if(!gcSafe)break;
      }
    }
    if(gcSafe){
      for(const p of tree.entries.keys()){
        if((p.startsWith('sync-v1/chunks/')||p.startsWith('sync-v1/aliases/')||p.startsWith('sync-v1/manifests/'))&&!protectedPaths.has(p)&&!writePaths.has(p))entries.push({path:p,sha:null});
      }
    }
    const headBytes=encode({version:1,device,manifest:manifestKey,generation});
    put(headP,await createBlob(headBytes));
    const newTree=await createTree(tree.treeSha,entries);
    const commit=await createCommit(newTree,tree.commitSha?[tree.commitSha]:[]);
    await updateRef(commit,tree.commitSha);
    treeCache=null;
    return {headSha:gitDigest(headBytes),manifest:manifestKey};
  }
  return {
    async stageChunk(request:Request,bytes:Uint8Array,out?:{staged?:StagedChunk|null}){
      await authorize(request);if(bytes.byteLength<1||bytes.byteLength>CHUNK_BYTES)fail('request_too_large');
      const plain=Buffer.from(bytes);
      const ref=await stageInto(plain);
      if(out)out.staged=ref;
      return {digest:digest(plain),bytes:plain.length};
    },
    async describeDevice(request:Request,device:string,knownHeadSha?:string){
      parse(id,device);await authorize(request);const h=await read(headPath(device));if(!h)return null;
      if(knownHeadSha===h.sha)return {unchanged:true as const,headSha:h.sha};
      const head=parse(Head,decode(h.bytes));if(head.device!==device)fail('integrity_error');
      const m=await read(`sync-v1/manifests/${head.manifest}.json`);if(!m||digest(m.bytes)!==head.manifest)fail('integrity_error');
      const manifest=parse(Manifest,decode(m!.bytes));if(manifest.device!==device||manifest.chunks.reduce((n,c)=>n+c.bytes,0)!==manifest.bytes)fail('integrity_error');
      return {headSha:h.sha,manifest:head.manifest,snapshot:manifest};
    },
    async readChunk(request:Request,key:string){
      parse(hash,key);await authorize(request);return fetchChunk(key);
    },
    async commitStaged(request:Request,value:unknown,expectedHeadSha:string|null,stagedRefs?:StagedChunk[]){
      await authorize(request);const manifest=parse(Manifest,value);
      if(manifest.chunks.reduce((n,c)=>n+c.bytes,0)!==manifest.bytes)fail('integrity_error');
      const refs=new Map<string,StagedChunk>();
      for(const ref of stagedRefs??[]){if(!validRef(ref))fail('invalid_data');refs.set(ref.plainDigest,ref);}
      const tree=await loadTree();
      const parts:Buffer[]=[];const staged=new Map<string,StagedChunk|null>();
      for(const c of manifest.chunks){
        if(tree.entries.has(`sync-v1/chunks/${c.digest}.bin`)||tree.entries.has(`sync-v1/aliases/${c.digest}.json`)){
          const part=await fetchChunk(c.digest);if(part.length!==c.bytes)fail('integrity_error');parts.push(part);staged.set(c.digest,null);continue;
        }
        const ref=refs.get(c.digest)??stagedLocal.get(c.digest)??fail('integrity_error');
        const part=await resolveStaged(ref);if(part.length!==c.bytes)fail('integrity_error');parts.push(part);staged.set(c.digest,ref);
      }
      const bytes=Buffer.concat(parts);if(digest(bytes)!==manifest.digest)fail('integrity_error');
      const archive=archiveData(decode(bytes));if(!encode(archive).equals(bytes))fail('invalid_archive');
      // Chunk boundaries are canonical: the client's manifest must describe
      // the record-boundary split of these exact bytes, so every client
      // derives the same chunks and unchanged chunks stay shared.
      const canonical=chunkArchiveBytes(bytes).map(p=>({digest:digest(p),bytes:p.length}));
      if(!encode(canonical).equals(encode(manifest.chunks)))fail('invalid_data');
      return commitPublish(manifest.device,manifest,expectedHeadSha,staged);
    },
    async readDevice(request:Request,device:string){parse(id,device);await authorize(request);return readSnapshot(device);},
    /** Read-only self-check for operators: walk the device's current head
     * and read every chunk back, decrypting the encrypted ones, so a key or
     * store problem surfaces here instead of inside a client sync. Nothing
     * is written and no archive content is exposed: the result carries only
     * the status and chunk counts (plus the error code on failure). An
     * archive with no encrypted chunks is a normal "nothing to verify"
     * success, as is a device with no stored snapshot yet. */
    async checkSync(request:Request,device:string){
      parse(id,device);await authorize(request);
      const h=await read(headPath(device));
      if(!h)return {device,status:'ok' as const,head:false,generation:null as number|null,chunks:0,encryptedChunks:0,plaintextChunks:0};
      let generation:number|null=null,encryptedChunks=0,plaintextChunks=0;
      try {
        const head=parse(Head,decode(h.bytes));if(head.device!==device)fail('integrity_error');generation=head.generation;
        const m=await read(`sync-v1/manifests/${head.manifest}.json`);if(!m||digest(m.bytes)!==head.manifest)fail('integrity_error');
        const manifest=parse(Manifest,decode(m!.bytes));if(manifest.device!==device||manifest.chunks.reduce((n,c)=>n+c.bytes,0)!==manifest.bytes)fail('integrity_error');
        for(const c of manifest.chunks){
          const alias=await read(`sync-v1/aliases/${c.digest}.json`);
          const part=await fetchChunk(c.digest);if(part.length!==c.bytes)fail('integrity_error');
          if(alias)encryptedChunks++;else plaintextChunks++;
        }
        return {device,status:'ok' as const,head:true,generation,chunks:manifest.chunks.length,encryptedChunks,plaintextChunks};
      } catch(e) {
        if(e instanceof SyncError)return {device,status:'failed' as const,head:true,generation,error:e.code,encryptedChunks,plaintextChunks};
        throw e;
      }
    },
    async listDevices(request:Request){await authorize(request);const r=await api(contentURL('sync-v1/heads'));if(r.status===404)return [];status(r);const rows=await json(r);if(!Array.isArray(rows)||rows.length>64)fail('device_limit');return rows.map((v:unknown)=>{const x=parse(z.object({type:z.literal('file'),name:z.string().regex(/^[a-zA-Z0-9_-]{1,64}\.json$/)}).passthrough(),v);return x.name.slice(0,-5);});},
    async publish(request:Request,device:string,value:unknown,expectedHeadSha:string|null){
      await authenticate(request);
      parse(id,device);if(expectedHeadSha!==null)parse(sha,expectedHeadSha);
      const archive:Archive=archiveData(value);
      const bytes=encode(archive);if(bytes.length>SNAPSHOT_BYTES)fail('request_too_large');await privateRepository();
      const parts=chunkArchiveBytes(bytes);
      const manifest:SnapshotManifest={version:1,device,digest:digest(bytes),bytes:bytes.length,chunks:parts.map(p=>({digest:digest(p),bytes:p.length}))};
      const staged=new Map<string,StagedChunk|null>();
      for(const part of parts){const plain=Buffer.from(part);const ref=await stageInto(plain);staged.set(digest(plain),ref);}
      return commitPublish(device,manifest,expectedHeadSha,staged);
    }
  };
}
