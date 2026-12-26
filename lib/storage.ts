import {mergeSyncedArchive, type ConflictChoice} from './sync-merge.ts';
import { mergeCatalog, type Catalog } from './tags.ts';
import { removeRecord, replaceRecord, validateArchive, emptyArchive, mergeArchive, RecordSchema, replaceCatalog, catalogFor, type Archive, type RecordItem } from './model.ts';
let promise:Promise<IDBDatabase>|undefined;
function open(){if(!promise)promise=new Promise((resolve,reject)=>{const request=indexedDB.open('sizuku-local-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('journal');request.onerror=()=>{promise=undefined;reject(Error('端末の保存領域を開けません。'));};request.onblocked=()=>{promise=undefined;reject(Error('別のタブを閉じて再試行してください。'));};request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();promise=undefined;};request.result.onclose=()=>{promise=undefined;};resolve(request.result);};});return promise;}
export async function readArchive():Promise<Archive>{const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('journal','readonly').objectStore('journal').get('main');r.onsuccess=()=>{try{resolve(validateArchive(r.result??emptyArchive()));}catch{reject(Error('保存データの形式を確認できません。元データは変更していません。'));}};r.onerror=()=>reject(Error('保存された記録を読めません。'));});}
async function mutate(fn:(a:Archive)=>Archive):Promise<Archive>{const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('journal','readwrite',{durability:'strict'}),store=tx.objectStore('journal'),r=store.get('main');let next:Archive,error:unknown;r.onsuccess=()=>{try{next=validateArchive(fn(validateArchive(r.result??emptyArchive())));store.put(next,'main');}catch(e){error=e;tx.abort();}};tx.oncomplete=()=>{resolve(next);};tx.onabort=tx.onerror=()=>reject(error??Error('保存できませんでした。入力は残っています。'));});}
export function addRecord(record:RecordItem){const valid=RecordSchema.parse(record);return mutate(a=>mergeArchive(a,{format:'sizuku-v1',records:[valid],tags:valid.tags}));}
export function addTag(name:string){const value=name.trim();if(!value||value.length>30)return Promise.reject(Error('タグは1〜30文字にしてください。'));return mutate(a=>replaceCatalog(a,mergeCatalog(catalogFor(a),[value])));}
export function importArchive(data:unknown){return mutate(a=>mergeArchive(a,data));}

export function saveCatalog(catalog:Catalog,rename?:{from:string;to:string}){return mutate(a=>replaceCatalog(a,catalog,rename));}

export function mergeRemoteArchives(archives:Archive[]){return mutate(a=>archives.reduce((current,incoming)=>mergeArchive(current,incoming),a));}
export type SyncState = {
 version: 2;
 uncertain?: boolean;
 headSha: string | null;
 base: Archive;
 lastSynced?: string;
 pending?: {snapshot: import('./sync-server').SnapshotManifest; expectedHeadSha: string | null; staged?: Record<string, import('./sync-server').StagedChunk>};
};
export async function readSyncState(): Promise<SyncState> {
 const db = await open();
 return new Promise((resolve, reject) => {
  const r = db.transaction('journal', 'readonly').objectStore('journal').get('sync');
  // The previous per-device coordinator never published production data.
  // Keep its local journal; start the shared head with no acknowledged base.
  r.onsuccess = () => resolve(r.result?.version === 2 ? r.result : {version: 2, headSha: null, base: emptyArchive()});
  r.onerror = () => reject(Error('同期状態を読めません。'));
 });
}
export async function writeSyncState(state: SyncState) {
 const db = await open();
 return new Promise<void>((resolve, reject) => {
  const tx = db.transaction('journal', 'readwrite', {durability: 'strict'});
  tx.objectStore('journal').put(state, 'sync');
  tx.oncomplete = () => resolve();
  tx.onabort = tx.onerror = () => reject(Error('同期状態を保存できません。'));
 });
}
export async function prepareSync(state: SyncState, remote: Archive, headSha: string | null, choice?: ConflictChoice) {
 const db = await open();
 return new Promise<{archive: Archive; state: SyncState}>((resolve, reject) => {
  const tx = db.transaction('journal', 'readwrite', {durability: 'strict'}), store = tx.objectStore('journal');
  const read = store.get('main');
  let archive: Archive, next: SyncState, error: unknown;
  read.onsuccess = () => {
   try {
    archive = mergeSyncedArchive(state.base, validateArchive(read.result ?? emptyArchive()), remote, choice, state.uncertain);
    next = {version: 2, headSha, base: remote, lastSynced: state.lastSynced};
    store.put(archive, 'main');
    store.put(next, 'sync');
   } catch (e) { error = e; tx.abort(); }
  };
  tx.oncomplete = () => resolve({archive, state: next});
  tx.onabort = tx.onerror = () => reject(error ?? Error('同期状態を保存できません。'));
 });
}

export function updateRecord(original:RecordItem,next:RecordItem){return mutate(a=>replaceRecord(a,original,next));}

export function deleteRecord(original:RecordItem){return mutate(a=>removeRecord(a,original));}
