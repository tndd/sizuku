import {validateArchive,mergeArchive,type Archive} from './model';
import {readArchive,mergeRemoteArchives,readSyncState,writeSyncState,type SyncState} from './storage';
import type {SnapshotManifest} from './sync-server';
const CHUNK_BYTES=512*1024;
type Description={headSha:string;manifest:string;snapshot:SnapshotManifest};
class SyncClientError extends Error{constructor(public code:string,message:string){super(message);}}
const messages:Record<string,string>={unauthorized:'接続キーでログインしてください。',not_configured:'サーバー側の同期設定がまだ完了していません。',access_denied:'保存先へのアクセス権限を確認してください。',conflict:'別の操作で保存先が更新されました。端末内の記録は保持しています。もう一度同期してください。',result_unknown:'送信結果を確認できませんでした。次の同期で保存先を照合します。',rate_limited:'少し待ってから同期してください。'};
async function request(action:Record<string,unknown>,binary=false){
 let response:Response;try{response=await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action),credentials:'same-origin',signal:AbortSignal.timeout(120000)});}catch{throw new SyncClientError('transport_unknown','通信できません。端末内の記録は保持しています。');}
 if(!response.ok){const data=await response.json().catch(()=>({}));throw new SyncClientError(data.status??'sync_failed',messages[data.status]??'同期できませんでした。端末内の記録は保持しています。');}
 return binary?new Uint8Array(await response.arrayBuffer()):response.json();
}
async function digest(bytes:Uint8Array){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(bytes)))].map(v=>v.toString(16).padStart(2,'0')).join('');}
async function download(info:Description):Promise<Archive>{
 const m=info.snapshot;if(!m||m.chunks.length>32||m.bytes>16*1024*1024||m.chunks.reduce((n,c)=>n+c.bytes,0)!==m.bytes)throw Error('同期データの大きさを確認できません。');
 const bytes=new Uint8Array(m.bytes);let offset=0;
 for(const part of m.chunks){const chunk=await request({action:'chunk',digest:part.digest},true) as Uint8Array;if(chunk.byteLength!==part.bytes||await digest(chunk)!==part.digest)throw Error('同期データの整合性を確認できません。');bytes.set(chunk,offset);offset+=chunk.length;}
 if(await digest(bytes)!==m.digest)throw Error('同期データの整合性を確認できません。');return validateArchive(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}
async function reconcile(state:SyncState){
 if(!state.pending)return state;
 const pending=state.pending,info=await request({action:'snapshot',device:state.device}) as Description|null;
 let headSha:string;
 if(info?.manifest===await digest(new TextEncoder().encode(JSON.stringify(pending.snapshot)))){await download(info);headSha=info.headSha;}
 else{
  if((info?.headSha??null)!==pending.expectedHeadSha)throw new SyncClientError('conflict',messages.conflict);
  const result=await request({action:'commit',snapshot:pending.snapshot,expectedHeadSha:pending.expectedHeadSha});headSha=result.headSha;
 }
 const next={device:state.device,headSha,lastSynced:state.lastSynced};await writeSyncState(next);return next;
}
let running:Promise<{archive:Archive;lastSynced:string}>|undefined;
async function perform(progress:(message:string)=>void,onArchive:(archive:Archive)=>void){
 let state=await readSyncState();progress('前回の送信結果を確認しています…');state=await reconcile(state);
 progress('保存先の記録を確認しています…');const {devices}=await request({action:'devices'});if(!Array.isArray(devices)||devices.length>64)throw Error('同期端末の一覧を確認できません。');
 let incoming:Archive|undefined;let expected:string|null=null;
 for(const device of devices){const info=await request({action:'snapshot',device}) as Description|null;if(!info)continue;const downloaded=await download(info);incoming=incoming?mergeArchive(incoming,downloaded):downloaded;if(device===state.device)expected=info.headSha;}
 // All remote snapshots must validate and merge in one durable transaction.
 const archive=incoming?await mergeRemoteArchives([incoming]):await readArchive();
 onArchive(archive);
 const bytes=new TextEncoder().encode(JSON.stringify(archive));if(bytes.length>16*1024*1024)throw Error('同期できる上限16MBを超えています。');
 const snapshot:SnapshotManifest={version:1,device:state.device,digest:await digest(bytes),bytes:bytes.length,chunks:[]};
 for(let offset=0;offset<bytes.length;offset+=CHUNK_BYTES){const chunk=bytes.subarray(offset,offset+CHUNK_BYTES),part={digest:await digest(chunk),bytes:chunk.length};snapshot.chunks.push(part);progress(`記録を送信しています… ${Math.floor(offset/CHUNK_BYTES)+1}/${Math.ceil(bytes.length/CHUNK_BYTES)}`);
  // Each HTTP request stays below 800 KiB, including base64 encoding.
  let content='';for(let i=0;i<chunk.length;i+=8192)content+=String.fromCharCode(...chunk.subarray(i,i+8192));const staged=await request({action:'stage',content:btoa(content)});if(staged.digest!==part.digest||staged.bytes!==part.bytes)throw Error('送信内容を確認できません。');
 }
 state={...state,pending:{snapshot,expectedHeadSha:expected}};await writeSyncState(state);progress('保存結果を照合しています…');
 const result=await request({action:'commit',snapshot,expectedHeadSha:expected});
 if(result.manifest!==await digest(new TextEncoder().encode(JSON.stringify(snapshot))))throw new SyncClientError('result_unknown',messages.result_unknown);
 const lastSynced=new Date().toISOString();await writeSyncState({device:state.device,headSha:result.headSha,lastSynced});return {archive,lastSynced};
}
export function synchronize(progress:(message:string)=>void=()=>{},onArchive:(archive:Archive)=>void=()=>{}){
 if(running)return running;
 running=(async()=>navigator.locks?await navigator.locks.request('sizuku-sync',()=>perform(progress,onArchive)):await perform(progress,onArchive))().finally(()=>{running=undefined;});return running;
}
