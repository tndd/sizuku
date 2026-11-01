/** Node/server ONLY. HTTP access is guarded by Vercel Deployment Protection and exact-origin checks.
 * No credentials are read from requests; callers supply server configuration only.
 * GitHub contents contract: https://docs.github.com/en/rest/repos/contents
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { validateArchive, type Archive } from './model.ts';

export const CHUNK_BYTES = 512 * 1024;
export const SNAPSHOT_BYTES = 16 * 1024 * 1024;
/** Stored form of an encrypted chunk: 12-byte IV + ciphertext + 16-byte GCM tag. */
export const ENCRYPTION_OVERHEAD = 28;
export const STORED_CHUNK_BYTES = CHUNK_BYTES + ENCRYPTION_OVERHEAD;
const MAX_JSON_BYTES = 1024 * 1024;
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const sha = z.string().regex(/^[a-f0-9]{40}$/);
export const Manifest = z.object({version:z.literal(1),device:id,digest:hash,bytes:z.number().int().min(1).max(SNAPSHOT_BYTES),chunks:z.array(z.object({digest:hash,bytes:z.number().int().min(1).max(CHUNK_BYTES)}).strict()).min(1).max(32)}).strict();
export type SnapshotManifest = z.infer<typeof Manifest>;
const Head = z.object({version:z.literal(1),device:id,manifest:hash,generation:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)}).strict();
/** Version 2 marks an encrypted chunk: the alias named by the plaintext digest
 * points at the stored chunk, which is addressed by its ciphertext digest.
 * Chunks without an alias are the legacy version 1 (plaintext) form. */
const ChunkAlias = z.object({version:z.literal(2),digest:hash,bytes:z.number().int().min(1).max(STORED_CHUNK_BYTES),plainBytes:z.number().int().min(1).max(CHUNK_BYTES)}).strict();
export class SyncError extends Error {
  code:string;
  constructor(code:string) { super(code); this.name='SyncError'; this.code=code; }
}
export type SyncConfig = {owner:string; repo:string; appOwner:string; appRepo:string; branch:string; token:string; ownerSubject:string; key?:Buffer|null};
/** Server-owned access boundary only. Never return request headers as a subject. */
export type SessionVerifier = (request:Request)=>Promise<{subject:string}|null>;
export const unconfiguredSessionVerifier:SessionVerifier = async()=>null;
const digest = (b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const gitDigest = (b:Uint8Array)=>createHash('sha1').update(`blob ${b.byteLength}\0`).update(b).digest('hex');
const fail=(code:string):never=>{throw new SyncError(code);};
const encode=(value:unknown)=>Buffer.from(JSON.stringify(value));
function parse<T>(schema:z.ZodType<T>,value:unknown):T { const r=schema.safeParse(value); return r.success?r.data:fail('invalid_data'); }

export function createSyncServer(config:SyncConfig, verify:SessionVerifier=unconfiguredSessionVerifier, fetcher:typeof fetch=fetch) {
  if(typeof window!=='undefined') fail('server_only');
  config=Object.freeze({...config});
  for(const s of [config.owner,config.repo,config.appOwner,config.appRepo]) if(!/^[a-zA-Z0-9_.-]{1,100}$/.test(s)||s==='.'||s==='..') fail('invalid_config');
  if(`${config.owner}/${config.repo}`.toLowerCase()===`${config.appOwner}/${config.appRepo}`.toLowerCase()) fail('separate_repository_required');
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(config.branch)||!config.token||!config.ownerSubject) fail('invalid_config');
  const encryptionKey=config.key??null;
  if(encryptionKey!==null&&(!Buffer.isBuffer(encryptionKey)||encryptionKey.length!==32)) fail('invalid_config');
  const base=`https://api.github.com/repos/${config.owner}/${config.repo}`;
  async function api(path:string,init:RequestInit={}) {
    try {return await fetcher(base+path,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:`Bearer ${config.token}`,'Content-Type':'application/json'}});}
    catch {return fail('transport_unknown');}
  }
  async function json(r:Response) {
    if(!r.body) return fail('invalid_response');
    const reader=r.body.getReader();const parts:Uint8Array[]=[];let n=0;
    try {for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>MAX_JSON_BYTES){await reader.cancel();return fail('response_too_large');}parts.push(x.value);}}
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
  async function put(path:string,bytes:Buffer,previous:string|null,maxBytes:number=CHUNK_BYTES) {
    if(bytes.length>maxBytes)fail('request_too_large');
    let r:Response;
    try {r=await api(`/contents/${path}`,{method:'PUT',body:JSON.stringify({message:'Save private journal snapshot',branch:config.branch,content:bytes.toString('base64'),...(previous?{sha:previous}:{})})});}
    catch(e){if(!(e instanceof SyncError)||e.code!=='transport_unknown')throw e;
      // One safe reconciliation read. Never retry an uncertain mutation.
      const back=await read(path,maxBytes).catch(()=>null);if(back?.bytes.equals(bytes))return back.sha;return fail('result_unknown');}
    if(r.status===409||r.status===422)fail('conflict');
    if(r.status>=500){const back=await read(path,maxBytes).catch(()=>null);if(back?.bytes.equals(bytes))return back.sha;return fail('result_unknown');}
    status(r);
    const back=await read(path,maxBytes);if(!back?.bytes.equals(bytes))fail('result_unknown');return back!.sha;
  }
  async function immutable(path:string,bytes:Buffer,maxBytes:number=CHUNK_BYTES) {
    const old=await read(path,maxBytes);if(old){if(!old.bytes.equals(bytes))fail('integrity_error');return;}
    try{await put(path,bytes,null,maxBytes);}catch(e){if(!(e instanceof SyncError)||e.code!=='conflict')throw e;const back=await read(path,maxBytes);if(!back?.bytes.equals(bytes))throw e;}
  }
  /** At-rest chunk store. Without a key a chunk is stored verbatim under its
   * plaintext digest (version 1). With a key the stored bytes are
   * IV || AES-256-GCM ciphertext || tag under the ciphertext digest, and a
   * version 2 alias named by the plaintext digest points at them, so every
   * client-visible digest stays the plaintext one. */
  function encryptChunk(plain:Buffer):Buffer {
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',encryptionKey!,iv);
    return Buffer.concat([iv,cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
  }
  function decryptChunk(stored:Buffer):Buffer {
    if(!encryptionKey||stored.length<=ENCRYPTION_OVERHEAD)fail('integrity_error');
    try {
      const decipher=createDecipheriv('aes-256-gcm',encryptionKey!,stored.subarray(0,12));
      decipher.setAuthTag(stored.subarray(stored.length-16));
      return Buffer.concat([decipher.update(stored.subarray(12,stored.length-16)),decipher.final()]);
    } catch {return fail('integrity_error');}
  }
  async function storeChunk(plain:Buffer) {
    if(!encryptionKey){await immutable(`sync-v1/chunks/${digest(plain)}.bin`,plain);return;}
    const plainDigest=digest(plain);
    // Storing is not write-once: clients stage every chunk of every snapshot,
    // so a leading chunk is routinely byte-identical to one already stored.
    // A fresh random IV would mint a different ciphertext each time and the
    // alias would then disagree with its own earlier bytes, so an existing
    // alias is verified by decryption instead of rewritten. The IV stays
    // random per stored chunk; nothing is re-encrypted or re-uploaded.
    if(await read(`sync-v1/aliases/${plainDigest}.json`)){
      const back=await fetchChunk(plainDigest);
      if(!back.equals(plain))fail('integrity_error');
      return;
    }
    const stored=encryptChunk(plain);
    await immutable(`sync-v1/chunks/${digest(stored)}.bin`,stored,STORED_CHUNK_BYTES);
    // The alias is written last: it is the marker that makes the chunk v2.
    await immutable(`sync-v1/aliases/${plainDigest}.json`,encode({version:2,digest:digest(stored),bytes:stored.length,plainBytes:plain.length}));
  }
  async function fetchChunk(plainDigest:string):Promise<Buffer> {
    const a=await read(`sync-v1/aliases/${plainDigest}.json`);
    if(a){
      if(!encryptionKey)fail('integrity_error');
      const alias=parse(ChunkAlias,decode(a.bytes));
      const stored=await read(`sync-v1/chunks/${alias.digest}.bin`,STORED_CHUNK_BYTES);
      if(!stored||stored.bytes.length!==alias.bytes||digest(stored.bytes)!==alias.digest)fail('integrity_error');
      const plain=decryptChunk(stored!.bytes);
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
  async function publishVerified(device:string,bytes:Buffer,snapshot:SnapshotManifest,expectedHeadSha:string|null) {
    if(expectedHeadSha!==null)parse(sha,expectedHeadSha);
    // Normalize chunk boundaries, just as publish() does. commitStaged only accepts
    // canonical archives, so the browser's manifest must describe this exact form.
    const chunks:Array<{digest:string;bytes:number}>=[];
    for(let i=0;i<bytes.length;i+=CHUNK_BYTES){const part=bytes.subarray(i,i+CHUNK_BYTES);chunks.push({digest:digest(part),bytes:part.length});}
    const manifest=encode({version:1,device,digest:digest(bytes),bytes:bytes.length,chunks});
    if(!manifest.equals(encode(snapshot)))fail('invalid_data');
    const key=digest(manifest),current=await read(headPath(device));
    const prior=current?parse(Head,decode(current.bytes)):null;
    if(prior&&prior.device!==device)fail('integrity_error');
    if(prior?.manifest===key){
      const existing=await read(`sync-v1/manifests/${key}.json`);
      if(!existing||!existing.bytes.equals(manifest))fail('integrity_error');
      return {headSha:current!.sha,manifest:key};
    }
    if((current?.sha??null)!==expectedHeadSha)fail('conflict');
    const generation=(prior?.generation??0)+1;
    if(!Number.isSafeInteger(generation))fail('generation_limit');
    await immutable(`sync-v1/manifests/${key}.json`,manifest);
    // Chunks and manifest were verified before the pointer; put reads back the
    // exact head bytes. No second full download is needed to confirm this write.
    const head=encode({version:1,device,manifest:key,generation});
    const headSha=await put(headPath(device),head,expectedHeadSha);
    return {headSha,manifest:key};
  }
  return {
    async stageChunk(request:Request,bytes:Uint8Array){
      await authorize(request);if(bytes.byteLength<1||bytes.byteLength>CHUNK_BYTES)fail('request_too_large');
      const plainDigest=digest(bytes);await storeChunk(Buffer.from(bytes));return {digest:plainDigest,bytes:bytes.byteLength};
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
    async commitStaged(request:Request,value:unknown,expectedHeadSha:string|null){
      await authorize(request);const manifest=parse(Manifest,value);
      if(manifest.chunks.reduce((n,c)=>n+c.bytes,0)!==manifest.bytes)fail('integrity_error');
      const parts:Buffer[]=[];for(const c of manifest.chunks){const part=await fetchChunk(c.digest);if(part.length!==c.bytes)fail('integrity_error');parts.push(part);}
      const bytes=Buffer.concat(parts);if(digest(bytes)!==manifest.digest)fail('integrity_error');
      const archive=archiveData(decode(bytes));if(!encode(archive).equals(bytes))fail('invalid_archive');
      return publishVerified(manifest.device,bytes,manifest,expectedHeadSha);
    },
    async readDevice(request:Request,device:string){parse(id,device);await authorize(request);return readSnapshot(device);},
    async listDevices(request:Request){await authorize(request);const r=await api(contentURL('sync-v1/heads'));if(r.status===404)return [];status(r);const rows=await json(r);if(!Array.isArray(rows)||rows.length>64)fail('device_limit');return rows.map((v:unknown)=>{const x=parse(z.object({type:z.literal('file'),name:z.string().regex(/^[a-zA-Z0-9_-]{1,64}\.json$/)}).passthrough(),v);return x.name.slice(0,-5);});},
    async publish(request:Request,device:string,value:unknown,expectedHeadSha:string|null){
      await authenticate(request);
      parse(id,device);if(expectedHeadSha!==null)parse(sha,expectedHeadSha);
      const archive:Archive=archiveData(value);
      const bytes=encode(archive);if(bytes.length>SNAPSHOT_BYTES)fail('request_too_large');await privateRepository();
      const chunks:Array<{digest:string;bytes:number}>=[];
      for(let i=0;i<bytes.length;i+=CHUNK_BYTES){const part=bytes.subarray(i,i+CHUNK_BYTES);chunks.push({digest:digest(part),bytes:part.length});}
      const manifest:SnapshotManifest={version:1,device,digest:digest(bytes),bytes:bytes.length,chunks};
      for(let i=0;i<chunks.length;i++)await storeChunk(bytes.subarray(i*CHUNK_BYTES,(i+1)*CHUNK_BYTES));
      return publishVerified(device,bytes,manifest,expectedHeadSha);
    }
  };
}
