'use client';
import {useEffect,useRef} from 'react';
import {Pencil} from 'lucide-react';
import type {RecordItem} from '../lib/model';
import {ratingLabels,recordRating} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagMark,quantityOf} from './TagControls';

export default function JournalEntry({record:r,catalog,bubbleColors,colors,local=false,onTag,onEdit}:{record:RecordItem;catalog:Catalog;bubbleColors:string[];colors:string[];local?:boolean;onTag?:(tag:string)=>void;onEdit?:()=>void}) {
 const score=recordRating(r);
 const press=useRef<{timer:ReturnType<typeof setTimeout>;x:number;y:number}|null>(null);
 const cancel=()=>{if(press.current)clearTimeout(press.current.timer);press.current=null;};
 useEffect(()=>()=>{if(press.current)clearTimeout(press.current.timer);},[]);
 return <article className="journal-entry" data-record-id={r.id}>
  <div className={`entry-main ${onEdit?'is-editable':''}`} onPointerDown={e=>{if(!onEdit||e.button!==0||!e.isPrimary)return;cancel();press.current={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{press.current=null;onEdit();},550)};}} onPointerMove={e=>{if(press.current&&Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>8)cancel();}} onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel} onContextMenu={e=>{if(onEdit){e.preventDefault();cancel();onEdit();}}}>
   <span className="timeline-dot" aria-hidden="true" style={{backgroundColor:colors[score-1]}}/>
   <time className="entry-time" dateTime={r.at}>{new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date(r.at))}</time>
   <div className="entry-content">
    {onEdit&&<button type="button" className="entry-edit" aria-label="この記録を編集" title="編集（記録の長押しでも開けます）" onPointerDown={e=>e.stopPropagation()} onContextMenu={e=>{e.preventDefault();e.stopPropagation();}} onClick={onEdit}><Pencil size={14} aria-hidden="true"/></button>}
   {r.note.trim()?<div className="bubble" style={{background:bubbleColors[score-1],color:'#242824'}}><p>{r.note}</p></div>:<span className="entry-rating-bar" style={{background:colors[score-1]}} role="img" aria-label={`体調：${ratingLabels[score-1]}`}/>}
   </div>
  </div>
  {r.tags.length>0&&<div className="entry-tags">{r.tags.map(tag=><button type="button" key={tag} onClick={()=>onTag?.(tag)} aria-label={`${tag}で検索`}><TagMark catalog={catalog} name={tag} quantity={quantityOf(r.quantities,tag)}/></button>)}</div>}
  {r.note.trim()&&<span className="sr-only">{ratingLabels[score-1]}</span>}
 </article>;
}
