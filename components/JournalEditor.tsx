'use client';
import {useEffect,useRef,useState} from 'react';
import {ratingLabels,recordRating,type RecordItem} from '../lib/model';
import {tokyoDateInputValue,tokyoTimeInputValue,recordAtFromTokyoParts,assertRecordAtNotFuture} from '../lib/record-time.ts';
import type {Catalog} from '../lib/tags';
import {TagPicker} from './TagControls';
import {Gauge,useAnimatedRating,blend} from './JournalComposer';
import {Calendar,Clock} from 'lucide-react';

export default function JournalEditor({record,catalog,usage,colors,onSave,onDelete,onClose,onSaveCatalog}:{record:RecordItem;catalog:Catalog;usage:Record<string,number>;colors:string[];onSave:(record:RecordItem)=>Promise<void>;onDelete:()=>Promise<void>;onClose:()=>void;onSaveCatalog?:(c:Catalog)=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null),saving=useRef(false);
 const [note,setNote]=useState(record.note),[rating,setRating]=useState(recordRating(record)),[tags,setTags]=useState(record.tags),[quantities,setQuantities]=useState(record.quantities??{}),[busy,setBusy]=useState(false),[action,setAction]=useState<'save'|'delete'>('save'),[error,setError]=useState('');
 const [dateInput,setDateInput]=useState(()=>tokyoDateInputValue(record.at));
 const [timeInput,setTimeInput]=useState(()=>tokyoTimeInputValue(record.at));
 const dateField=useRef<HTMLInputElement>(null),timeField=useRef<HTMLInputElement>(null);
 const initialDateInput=useRef(dateInput),initialTimeInput=useRef(timeInput);
 const [ratingOpen,setRatingOpen]=useState(false);
 const ratingTrigger=useRef<HTMLButtonElement>(null),ratingRoot=useRef<HTMLDivElement>(null);
 const animatedRating=useAnimatedRating(rating),gaugeColor=blend(colors,animatedRating);
 useEffect(()=>{const node=dialog.current!;node.showModal();return()=>node.close();},[]);
 // The meter menu lives inside the dialog (no portal: a native dialog is a
 // top layer, so a body-level list would end up behind it). It is absolutely
 // positioned, so closing it on pointerdown cannot shift the layout and
 // swallow the click that follows, unlike the in-flow chart settings panel.
 useEffect(()=>{if(!ratingOpen)return;function outside(event:PointerEvent){if(!ratingRoot.current?.contains(event.target as Node))setRatingOpen(false);}document.addEventListener('pointerdown',outside,true);return()=>document.removeEventListener('pointerdown',outside,true);},[ratingOpen]);
 function closeRating(focus:boolean){setRatingOpen(false);if(focus)ratingTrigger.current?.focus({preventScroll:true});}
 // The native picker indicator is hidden (CSS) and each field carries its
 // own Lucide icon instead, so the calendar belongs to the date and the
 // clock to the time at a glance; the icon button opens the same native
 // picker the indicator used to.
 function openPicker(field:React.RefObject<HTMLInputElement|null>){
  const el=field.current;if(!el||el.disabled)return;
  try{el.showPicker();}catch{el.focus();}
 }
 function chooseRating(next:number){setRating(next);closeRating(true);}
 function ratingKeys(event:React.KeyboardEvent){
  if(event.key==='Escape'){if(ratingOpen){event.preventDefault();event.stopPropagation();closeRating(true);}return;}
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  if(!ratingOpen){setRatingOpen(true);return;}
  const items=[...(ratingRoot.current?.querySelectorAll<HTMLButtonElement>('.editor-rating-menu button:not(:disabled)')??[])];
  if(!items.length)return;
  const index=items.indexOf(document.activeElement as HTMLButtonElement);
  event.preventDefault();
  if(index<0)items[rating-1]?.focus();else items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
 }
 async function save(){
  if(saving.current)return;saving.current=true;setAction('save');setBusy(true);setError('');
  try{const at=dateInput===initialDateInput.current&&timeInput===initialTimeInput.current?record.at:recordAtFromTokyoParts(dateInput,timeInput);if(at!==record.at)assertRecordAtNotFuture(at);await onSave({...record,at,note:note.trim(),rating,ratingExplicit:true,tags,quantities:Object.fromEntries(tags.filter(t=>Object.hasOwn(quantities,t)).map(t=>[t,quantities[t]]))});}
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
  <form onSubmit={e=>{e.preventDefault();void save();}}>
   <div className="editor-datetime">
    <div className="editor-at"><label>日付<input ref={dateField} type="date" aria-label="記録の日付" value={dateInput} max={tokyoDateInputValue(new Date().toISOString())} disabled={busy} onChange={e=>setDateInput(e.target.value)}/></label><button type="button" className="editor-at-picker" aria-label="カレンダーで日付を選ぶ" disabled={busy} onClick={()=>openPicker(dateField)}><Calendar size={18} strokeWidth={2} aria-hidden="true"/></button></div>
    <div className="editor-at"><label>時刻<input ref={timeField} type="time" aria-label="記録の時刻" value={timeInput} disabled={busy} onChange={e=>setTimeInput(e.target.value)}/></label><button type="button" className="editor-at-picker" aria-label="時計で時刻を選ぶ" disabled={busy} onClick={()=>openPicker(timeField)}><Clock size={18} strokeWidth={2} aria-hidden="true"/></button></div>
   </div>
   <label className="editor-note">ひとこと<textarea aria-label="編集するひとこと" value={note} maxLength={4000} rows={3} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
   <div className="editor-tags-row">
    <details className="editor-tags"><summary>タグ・数量を編集{tags.length?`（${tags.length}）`:''}</summary><TagPicker catalog={catalog} usage={usage} chosen={tags} quantities={quantities} onChosen={setTags} onQuantities={setQuantities} disabled={busy} onSaveCatalog={onSaveCatalog}/></details>
    <div className="editor-rating-meter" ref={ratingRoot} onKeyDown={ratingKeys}>
     <button type="button" ref={ratingTrigger} className="dial-button" disabled={busy} aria-label={`体調を選択：${ratingLabels[rating-1]}`} aria-expanded={ratingOpen} aria-controls="editor-rating-menu" onClick={()=>setRatingOpen(!ratingOpen)}><Gauge value={animatedRating} color={gaugeColor}/></button>
     {ratingOpen&&<div id="editor-rating-menu" className="editor-rating-menu" role="group" aria-label="体調の選択">
      {ratingLabels.map((label,i)=><button type="button" key={label} aria-pressed={rating===i+1} disabled={busy} onClick={()=>chooseRating(i+1)}><span className="sheet-rating-dot" style={{background:colors[i]}} aria-hidden="true"/>{label}{rating===i+1&&<span className="sheet-rating-check" aria-hidden="true">✓</span>}</button>)}
     </div>}
    </div>
   </div>
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="editor-actions"><button type="button" className="editor-delete" disabled={busy} onClick={()=>void remove()}>{busy&&action==='delete'?'削除中…':'この記録を削除'}</button><button type="submit" className="pill" disabled={busy}>{busy&&action==='save'?'保存中…':'変更を保存'}</button></div>
  </form>
 </dialog>;
}
