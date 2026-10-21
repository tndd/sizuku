'use client';
import {useEffect,useRef} from 'react';
import {Pencil} from 'lucide-react';
import type {RecordItem} from '../lib/model';
import {ratingLabels} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagMark,quantityOf} from './TagControls';

export default function JournalEntry({record:r,catalog,bubbleColors,colors,local=false,onTag,onEdit}:{record:RecordItem;catalog:Catalog;bubbleColors:string[];colors:string[];local?:boolean;onTag?:(tag:string)=>void;onEdit?:()=>void}) {
 const press=useRef<{timer:ReturnType<typeof setTimeout>;x:number;y:number}|null>(null);
 const cancel=()=>{if(press.current)clearTimeout(press.current.timer);press.current=null;};
 useEffect(()=>()=>{if(press.current)clearTimeout(press.current.timer);},[]);
 return <article className="journal-entry" data-record-id={r.id}>
  <div className={`entry-main ${onEdit?'is-editable':''}`} onPointerDown={e=>{if(!onEdit||e.button!==0||!e.isPrimary)return;cancel();press.current={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{press.current=null;onEdit();},550)};}} onPointerMove={e=>{if(press.current&&Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>8)cancel();}} onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel} onContextMenu={e=>{if(onEdit){e.preventDefault();cancel();onEdit();}}}>
   <span className="timeline-dot" aria-hidden="true" style={{backgroundColor:r.ratingExplicit?colors[r.rating-1]:'#b5beb9'}}/>
   {onEdit?<button type="button" className="entry-time" aria-label="この記録を編集" title="編集（記録の長押しでも開けます）" onClick={onEdit}><time dateTime={r.at}>{new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date(r.at))}</time><Pencil size={10} aria-hidden="true"/></button>:<time dateTime={r.at}>{new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date(r.at))}</time>}
   {r.note.trim()?<div className="bubble" style={{background:bubbleColors[r.rating-1],color:'#242824'}}><p>{r.note}</p></div>:<span className="entry-rating-bar" style={{background:r.ratingExplicit?colors[r.rating-1]:bubbleColors[2]}} role="img" aria-label={r.ratingExplicit?`体調：${ratingLabels[r.rating-1]}`:'体調は未選択'}/>}
  </div>
  {r.tags.length>0&&<div className="entry-tags">{r.tags.map(tag=><button type="button" key={tag} onClick={()=>onTag?.(tag)} aria-label={`${tag}で検索`}><TagMark catalog={catalog} name={tag} quantity={quantityOf(r.quantities,tag)}/></button>)}</div>}
  {r.note.trim()&&<span className="sr-only">{r.ratingExplicit?ratingLabels[r.rating-1]:'体調は未選択'}</span>}
 </article>;
}
