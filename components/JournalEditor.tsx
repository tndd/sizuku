'use client';
import {useEffect,useRef,useState} from 'react';
import {ratingLabels,recordRating,type RecordItem} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagPicker} from './TagControls';

export default function JournalEditor({record,catalog,usage,colors,onSave,onClose}:{record:RecordItem;catalog:Catalog;usage:Record<string,number>;colors:string[];onSave:(record:RecordItem)=>Promise<void>;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),saving=useRef(false);
 const [note,setNote]=useState(record.note),[rating,setRating]=useState(recordRating(record)),[tags,setTags]=useState(record.tags),[quantities,setQuantities]=useState(record.quantities??{}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const node=dialog.current!;node.showModal();return()=>node.close();},[]);
 async function save(){
  if(saving.current)return;saving.current=true;setBusy(true);setError('');
  try{await onSave({...record,note:note.trim(),rating,ratingExplicit:true,tags,quantities:Object.fromEntries(tags.filter(t=>Object.hasOwn(quantities,t)).map(t=>[t,quantities[t]]))});}
  catch(e){setError((e as Error).message);}
  finally{saving.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="journal-editor" aria-labelledby="editor-title" onCancel={e=>{e.preventDefault();if(!saving.current)onClose();}}>
  <div className="section-heading"><h2 id="editor-title">記録を編集</h2><button type="button" className="icon" aria-label="編集を閉じる" disabled={busy} onClick={onClose}>×</button></div>
  <p className="muted">{new Intl.DateTimeFormat('ja',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'}).format(new Date(record.at))}</p>
  <form onSubmit={e=>{e.preventDefault();void save();}}>
   <label className="editor-note">ひとこと<textarea aria-label="編集するひとこと" value={note} maxLength={4000} rows={3} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
   <label className="editor-rating">体調
    <span className="editor-rating-value" aria-live="polite"><span className="editor-rating-dot" aria-hidden="true" style={{backgroundColor:colors[rating-1]}}/>{ratingLabels[rating-1]}</span>
    <input type="range" min="1" max="5" step="1" aria-label="編集する体調" aria-valuetext={ratingLabels[rating-1]} disabled={busy} value={rating} style={{accentColor:colors[rating-1]}} onChange={e=>{const next=e.currentTarget.valueAsNumber;if(Number.isInteger(next)&&next>=1&&next<=5)setRating(next);}}/>
   </label>
   <details className="editor-tags"><summary>タグ・数量を編集{tags.length?`（${tags.length}）`:''}</summary><TagPicker catalog={catalog} usage={usage} chosen={tags} quantities={quantities} onChosen={setTags} onQuantities={setQuantities} disabled={busy}/></details>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="editor-actions"><button type="button" className="quiet" disabled={busy} onClick={onClose}>キャンセル</button><button type="submit" className="pill" disabled={busy}>{busy?'保存中…':'変更を保存'}</button></div>
  </form>
 </dialog>;
}
