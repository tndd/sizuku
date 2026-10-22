'use client';
import {useEffect,useRef,useState} from 'react';
import {Pencil} from 'lucide-react';
import type {RecordItem} from '../lib/model';
import {ratingLabels,recordRating} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagMark,quantityOf} from './TagControls';

export default function JournalEntry({record:r,catalog,bubbleColors,colors,local=false,onTag,onEdit}:{record:RecordItem;catalog:Catalog;bubbleColors:string[];colors:string[];local?:boolean;onTag?:(tag:string)=>void;onEdit?:()=>void}) {
 const score=recordRating(r);
 const [editVisible,setEditVisible]=useState(false);
 const editButton=useRef<HTMLButtonElement>(null),hideTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const gesture=useRef<{x:number;y:number;at:number}|null>(null);
 const clearHide=()=>{if(hideTimer.current!==null)clearTimeout(hideTimer.current);hideTimer.current=null;};
 const reveal=()=>{clearHide();setEditVisible(true);hideTimer.current=setTimeout(()=>{hideTimer.current=null;if(document.activeElement!==editButton.current)setEditVisible(false);},1000);};
 useEffect(()=>()=>{if(hideTimer.current!==null)clearTimeout(hideTimer.current);gesture.current=null;},[]);
 const tapHandlers={
  onPointerDown:(e:React.PointerEvent<HTMLElement>)=>{gesture.current=null;if(!onEdit||e.button!==0||!e.isPrimary||(e.target as Element).closest('a,button,input,textarea,select,[contenteditable="true"],[role="button"]'))return;gesture.current={x:e.clientX,y:e.clientY,at:Date.now()};},
  onPointerMove:(e:React.PointerEvent<HTMLElement>)=>{if(gesture.current&&Math.hypot(e.clientX-gesture.current.x,e.clientY-gesture.current.y)>8)gesture.current=null;},
  onPointerCancel:()=>{gesture.current=null;},
  onPointerLeave:()=>{gesture.current=null;},
  onPointerUp:(e:React.PointerEvent<HTMLElement>)=>{const tap=gesture.current;gesture.current=null;if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=8&&Date.now()-tap.at<500&&!window.getSelection()?.toString())reveal();},
 };
 const editControl=onEdit?<button ref={editButton} type="button" className={editVisible?'entry-edit is-revealed':'entry-edit'} aria-label="この記録を編集" title="編集" onFocus={()=>{clearHide();setEditVisible(true);}} onBlur={reveal} onPointerDown={clearHide} onClick={onEdit}><Pencil size={14} aria-hidden="true"/></button>:null;
 return <article className="journal-entry" data-record-id={r.id}>
  <div className={`entry-main ${onEdit?'is-editable':''}`}>
   <span className="timeline-dot" aria-hidden="true" style={{backgroundColor:colors[score-1]}}/>
   <time className="entry-time" dateTime={r.at}>{new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date(r.at))}</time>
   <div className="entry-content">
    {!r.note.trim()&&editControl}
   {r.note.trim()?<div className="bubble" {...tapHandlers} style={{background:bubbleColors[score-1],color:'#242824'}}>{editControl}<p>{r.note}</p></div>:<span className="entry-rating-bar" {...tapHandlers} style={{background:colors[score-1]}} role="img" aria-label={`体調：${ratingLabels[score-1]}`}/>}
   </div>
  </div>
  {r.tags.length>0&&<div className="entry-tags">{r.tags.map(tag=><button type="button" key={tag} onClick={()=>onTag?.(tag)} aria-label={`${tag}で検索`}><TagMark catalog={catalog} name={tag} quantity={quantityOf(r.quantities,tag)}/></button>)}</div>}
  {r.note.trim()&&<span className="sr-only">{ratingLabels[score-1]}</span>}
 </article>;
}
