'use client';
import {useEffect,useRef,useState} from 'react';
import {ratingLabels,type RecordItem} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagPicker} from './TagControls';

export default function JournalEditor({record,catalog,usage,onSave,onClose}:{record:RecordItem;catalog:Catalog;usage:Record<string,number>;onSave:(record:RecordItem)=>Promise<void>;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),saving=useRef(false);
 const [note,setNote]=useState(record.note),[rating,setRating]=useState(record.rating),[explicit,setExplicit]=useState(record.ratingExplicit),[tags,setTags]=useState(record.tags),[quantities,setQuantities]=useState(record.quantities??{}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const node=dialog.current!;node.showModal();return()=>node.close();},[]);
 async function save(){
  if(saving.current)return;saving.current=true;setBusy(true);setError('');
  try{await onSave({...record,note:note.trim(),rating,ratingExplicit:explicit,tags,quantities:Object.fromEntries(tags.filter(t=>Object.hasOwn(quantities,t)).map(t=>[t,quantities[t]]))});}
  catch(e){setError((e as Error).message);}
  finally{saving.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="journal-editor" aria-labelledby="editor-title" onCancel={e=>{e.preventDefault();if(!saving.current)onClose();}}>
  <div className="section-heading"><h2 id="editor-title">記録を編集</h2><button type="button" className="icon" aria-label="編集を閉じる" disabled={busy} onClick={onClose}>×</button></div>
  <p className="muted">{new Intl.DateTimeFormat('ja',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'}).format(new Date(record.at))}</p>
  <form onSubmit={e=>{e.preventDefault();void save();}}>
   <label className="editor-note">ひとこと<textarea aria-label="編集するひとこと" value={note} maxLength={4000} rows={3} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
   <label className="editor-rating">体調<select aria-label="編集する体調" disabled={busy} value={explicit?rating:''} onChange={e=>{setExplicit(e.target.value!=='');if(e.target.value)setRating(Number(e.target.value));}}><option value="">未選択</option>{ratingLabels.map((label,i)=><option key={label} value={i+1}>{label}</option>)}</select></label>
   <details className="editor-tags"><summary>タグ・数量を編集{tags.length?`（${tags.length}）`:''}</summary><TagPicker catalog={catalog} usage={usage} chosen={tags} quantities={quantities} onChosen={setTags} onQuantities={setQuantities} disabled={busy}/></details>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="editor-actions"><button type="button" className="quiet" disabled={busy} onClick={onClose}>キャンセル</button><button type="submit" className="pill" disabled={busy||(!note.trim()&&!tags.length&&!explicit)}>{busy?'保存中…':'変更を保存'}</button></div>
  </form>
 </dialog>;
}
