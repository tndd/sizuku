'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {synchronize} from '../lib/sync-client';
import {readSyncState} from '../lib/storage';
import type {Archive} from '../lib/model';
type Status={configured:boolean;authenticated:boolean;repository?:string};
export default function RepositorySync({visible,demo,ready,revision,onArchive,onStatus}:{visible:boolean;demo:boolean;ready:boolean;revision:number;onArchive:(archive:Archive)=>void;onStatus:(message:string)=>void}){
 const [status,setStatus]=useState<Status|null>(null),[key,setKey]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[lastSynced,setLastSynced]=useState('');
 const active=useRef(false),attemptedRevision=useRef(0),latestRevision=useRef(revision);latestRevision.current=revision;
 const callbacks=useRef({onArchive,onStatus});callbacks.current={onArchive,onStatus};
 const refresh=useCallback(async()=>{try{const r=await fetch('/api/sync',{cache:'no-store'}),s=await r.json();if(r.ok||r.status===503)setStatus(s);else throw Error();}catch{setError('同期設定を確認できません。接続を確認してください。');}},[]);
 useEffect(()=>{void refresh();readSyncState().then(s=>setLastSynced(s.lastSynced??'')).catch(()=>{});},[refresh]);
 const sync=useCallback(async()=>{
  if(active.current||demo||!ready||!status?.authenticated)return;active.current=true;setBusy(true);setError('');const startedRevision=latestRevision.current;
  try{const result=await synchronize(setMessage,archive=>callbacks.current.onArchive(archive));setLastSynced(result.lastSynced);setMessage('非公開リポジトリに保存しました。');attemptedRevision.current=startedRevision;}
  catch(e){setError((e as Error).message);setMessage('');}
  finally{active.current=false;setBusy(false);attemptedRevision.current=startedRevision;}
 },[demo,ready,status?.authenticated]);
 useEffect(()=>{if(!revision||revision===attemptedRevision.current||!status?.authenticated||demo||busy)return;const timer=setTimeout(()=>void sync(),1800);return()=>clearTimeout(timer);},[revision,status?.authenticated,demo,busy,sync]);
 useEffect(()=>{if(!status?.authenticated)return;const resume=()=>{void refresh();if(navigator.onLine)void sync();};window.addEventListener('online',resume);window.addEventListener('focus',resume);return()=>{window.removeEventListener('online',resume);window.removeEventListener('focus',resume);};},[sync,refresh,status?.authenticated]);
 useEffect(()=>{callbacks.current.onStatus(busy?'同期中…':error&&status?.authenticated?'同期を再試行できます（設定）':'');},[busy,error,status?.authenticated]);
 async function login(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const r=await fetch('/api/sync/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});if(!r.ok)throw Error(r.status===429?'少し待ってからログインしてください。':'接続キーを確認してください。');setKey('');await refresh();setMessage('ログインしました。「今すぐ同期」で保存先の記録を取り込めます。');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function logout(){setBusy(true);setError('');try{const r=await fetch('/api/sync/session',{method:'DELETE'});if(!r.ok)throw Error('ログアウトできませんでした。');await refresh();setMessage('ログアウトしました。端末内の記録は残っています。');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <section className="repository-sync" hidden={!visible} aria-label="非公開リポジトリとの同期"><h3>保存と同期</h3>
 <p className="footnote">記録はまずこの端末に保存します。ログイン後は新しい記録やタグの変更を非公開リポジトリへ自動送信します。</p>
 {!status?<p>接続設定を確認しています…</p>:!status.configured?<p>サーバー側の同期設定がまだ完了していません。端末内への保存は利用できます。</p>:<><p className="sync-destination">保存先：{status.repository} <span>非公開</span></p>
 {!status.authenticated?<form onSubmit={e=>void login(e)}><label htmlFor="sync-owner-key">所有者の接続キー</label><input id="sync-owner-key" type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} disabled={busy||demo}/><button className="pill" disabled={busy||demo||!key}>ログイン</button></form>:<><p>所有者としてログイン済み</p><div className="sync-actions"><button className="pill" disabled={busy||demo||!ready} onClick={()=>void sync()}>{busy?'同期中…':'今すぐ同期'}</button><button className="quiet" disabled={busy} onClick={()=>void logout()}>ログアウト</button></div></>}
 {lastSynced&&<p className="footnote">最終同期：{new Intl.DateTimeFormat('ja-JP',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Tokyo'}).format(new Date(lastSynced))}</p>}</>}
 {demo&&<p className="footnote">デモの架空データは同期しません。</p>}{message&&<p role="status">{message}</p>}{error&&<p role="alert" className="error">{error}</p>}
 <p className="footnote">通信できない場合も端末内の記録は残ります。タグ設定や同じIDの記録が競合した場合は、上書きせず停止します。別端末の変更は「今すぐ同期」またはアプリに戻ったときに取り込みます。</p></section>;
}
