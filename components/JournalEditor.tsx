'use client';
import {useEffect,useRef,useState} from 'react';
import {ratingLabels,recordRating,type RecordItem} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagPicker} from './TagControls';
import EditorRatingSlider from './EditorRatingSlider';

export default function JournalEditor({record,catalog,usage,colors,onSave,onDelete,onClose}:{record:RecordItem;catalog:Catalog;usage:Record<string,number>;colors:string[];onSave:(record:RecordItem)=>Promise<void>;onDelete:()=>Promise<void>;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),saving=useRef(false);
 const [note,setNote]=useState(record.note),[rating,setRating]=useState(recordRating(record)),[tags,setTags]=useState(record.tags),[quantities,setQuantities]=useState(record.quantities??{}),[busy,setBusy]=useState(false),[action,setAction]=useState<'save'|'delete'>('save'),[error,setError]=useState('');
 useEffect(()=>{const node=dialog.current!;node.showModal();return()=>node.close();},[]);
 async function save(){
  if(saving.current)return;saving.current=true;setAction('save');setBusy(true);setError('');
  try{await onSave({...record,note:note.trim(),rating,ratingExplicit:true,tags,quantities:Object.fromEntries(tags.filter(t=>Object.hasOwn(quantities,t)).map(t=>[t,quantities[t]]))});}
  catch(e){setError((e as Error).message);}
  finally{saving.current=false;setBusy(false);}
 }
 async function remove(){
  if(saving.current)return;
  if(!window.confirm('この記録を削除しますか？このアプリから元に戻せません。'))return;
  saving.current=true;setAction('delete');setBusy(true);setError('');
  try{await onDelete();}catch(e){setError((e as Error).message);}finally{saving.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="journal-editor" aria-labelledby="editor-title" onCancel={e=>{e.preventDefault();if(!saving.current)onClose();}}>
  <div className="section-heading"><h2 id="editor-title">記録を編集</h2><button type="button" className="icon editor-close" aria-label="編集を閉じる" disabled={busy} onClick={()=>{if(!saving.current)onClose();}}>×</button></div>
  <p className="muted">{new Intl.DateTimeFormat('ja',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'}).format(new Date(record.at))}</p>
  <form onSubmit={e=>{e.preventDefault();void save();}}>
   <label className="editor-note">ひとこと<textarea aria-label="編集するひとこと" value={note} maxLength={4000} rows={3} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
   <label className="editor-rating" htmlFor="editor-rating-input">体調
    <span className="editor-rating-value" aria-live="polite"><span className="editor-rating-dot" aria-hidden="true" style={{backgroundColor:colors[rating-1]}}/>{ratingLabels[rating-1]}</span>
    <EditorRatingSlider value={rating} onChange={setRating} colors={colors} disabled={busy}/>
   </label>
   <details className="editor-tags"><summary>タグ・数量を編集{tags.length?`（${tags.length}）`:''}</summary><TagPicker catalog={catalog} usage={usage} chosen={tags} quantities={quantities} onChosen={setTags} onQuantities={setQuantities} disabled={busy}/></details>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="editor-actions"><button type="button" className="editor-delete" disabled={busy} onClick={()=>void remove()}>{busy&&action==='delete'?'削除中…':'この記録を削除'}</button><button type="submit" className="pill" disabled={busy}>{busy&&action==='save'?'保存中…':'変更を保存'}</button></div>
  </form>
 </dialog>;
}
