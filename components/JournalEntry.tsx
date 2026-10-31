'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Pencil} from 'lucide-react';
import type {RecordItem} from '../lib/model';
import {ratingLabels,recordRating} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagMark,quantityOf} from './TagControls';

export default function JournalEntry({record:r,catalog,bubbleColors,colors,local=false,dark=false,fx,onEdit}:{record:RecordItem;catalog:Catalog;bubbleColors:string[];colors:string[];local?:boolean;dark?:boolean;fx?:'line'|'noline';onEdit?:()=>void}) {
 const score=recordRating(r);
 // Plan C type ruler (mock sizuku-10): the hour renders large and the
 // colon + minutes small, so the time is split into two spans here.
 const timeParts=new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(r.at));
 const hour=timeParts.find(part=>part.type==='hour')?.value??'';
 const minute=timeParts.find(part=>part.type==='minute')?.value??'';
 const menuId=useId(),anchor=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState({left:0,top:0});
 const [editVisible,setEditVisible]=useState(false);
 const editButton=useRef<HTMLButtonElement>(null),hideTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const revealedScrollY=useRef(0);
 const gesture=useRef<{x:number;y:number;at:number}|null>(null);
 const clearHide=()=>{if(hideTimer.current!==null)clearTimeout(hideTimer.current);hideTimer.current=null;};
 const hide=()=>{clearHide();setEditVisible(false);if(document.activeElement===editButton.current)editButton.current?.blur();};
 const reveal=(keepFocused=false)=>{
  const rect=anchor.current?.getBoundingClientRect();if(!rect)return;
  const viewport=window.visualViewport,left=viewport?.offsetLeft??0,top=viewport?.offsetTop??0,width=viewport?.width??innerWidth,height=viewport?.height??innerHeight;
  const minTop=top+52,maxTop=Math.max(minTop,top+height-52);
  revealedScrollY.current=window.scrollY;
  setPosition({left:Math.max(left+8,Math.min(rect.right-44,left+width-52)),top:Math.max(minTop,Math.min(rect.top-48>=minTop?rect.top-48:rect.bottom+4,maxTop))});
  window.dispatchEvent(new CustomEvent('sizuku:entry-edit-reveal',{detail:menuId}));
  clearHide();setEditVisible(true);if(!keepFocused)hideTimer.current=setTimeout(()=>{hideTimer.current=null;if(document.activeElement!==editButton.current)setEditVisible(false);},1000);
 };
 // While the button is already revealed, focus must not recompute its
 // position: moving it between pointerdown and click drops the click onto
 // whatever is behind it. Focus only positions a button that is still
 // hidden (keyboard navigation reaching it directly).
 const focusReveal=()=>{if(editVisible){clearHide();return;}reveal(true);};
 useEffect(()=>{const peer=(event:Event)=>{if((event as CustomEvent<string>).detail!==menuId)hide();};window.addEventListener('sizuku:entry-edit-reveal',peer);return()=>window.removeEventListener('sizuku:entry-edit-reveal',peer);},[menuId]);
 useEffect(()=>{
  if(!editVisible)return;
  const outside=(event:PointerEvent)=>{if(!anchor.current?.contains(event.target as Node)&&!editButton.current?.contains(event.target as Node))hide();};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')hide();};
  // Dismiss on scroll only once the page has actually moved away from the
  // reveal point: the tap that reveals the button (and the layout settling
  // right after a submit) fires small anchoring scrolls of its own, and
  // hiding on those makes the button impossible to click.
  const scrolledAway=()=>{if(Math.abs(window.scrollY-revealedScrollY.current)>24)hide();};
  document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape);
  window.addEventListener('scroll',scrolledAway,true);window.addEventListener('resize',hide);window.visualViewport?.addEventListener('resize',hide);window.visualViewport?.addEventListener('scroll',hide);
  return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape);window.removeEventListener('scroll',scrolledAway,true);window.removeEventListener('resize',hide);window.visualViewport?.removeEventListener('resize',hide);window.visualViewport?.removeEventListener('scroll',hide);};
 },[editVisible]);
 useEffect(()=>()=>{if(hideTimer.current!==null)clearTimeout(hideTimer.current);gesture.current=null;},[]);
 const tapHandlers={
  onPointerDown:(e:React.PointerEvent<HTMLElement>)=>{gesture.current=null;if(!onEdit||e.button!==0||!e.isPrimary||(e.target as Element).closest('a,button,input,textarea,select,[contenteditable="true"],[role="button"]'))return;gesture.current={x:e.clientX,y:e.clientY,at:Date.now()};},
  onPointerMove:(e:React.PointerEvent<HTMLElement>)=>{if(gesture.current&&Math.hypot(e.clientX-gesture.current.x,e.clientY-gesture.current.y)>8)gesture.current=null;},
  onPointerCancel:()=>{gesture.current=null;},
  onPointerLeave:()=>{gesture.current=null;},
  onPointerUp:(e:React.PointerEvent<HTMLElement>)=>{const tap=gesture.current;gesture.current=null;if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=8&&Date.now()-tap.at<500&&!window.getSelection()?.toString())reveal();},
 };
 const editControl=onEdit?<button ref={editButton} type="button" className={editVisible?'entry-edit is-revealed':'entry-edit'} aria-label="この記録を編集" title="編集" style={position} onFocus={focusReveal} onBlur={hide} onPointerDown={clearHide} onClick={()=>{hide();onEdit();}}><Pencil size={14} aria-hidden="true"/></button>:null;
 return <article className={`journal-entry${fx?` is-send-fx fx-${fx}`:''}`} data-record-id={r.id}>
  <div className="entry-head">
   <span className="timeline-dot" aria-hidden="true" style={{backgroundColor:colors[score-1],...(fx?{'--fx-color':colors[score-1]} as React.CSSProperties:undefined)}}/>
   {fx&&<><span className="send-ripple r1" aria-hidden="true"/><span className="send-ripple r2" aria-hidden="true"/></>}
   <time className="entry-time" dateTime={r.at}><span className="time-hh">{hour}</span><span className="time-mm">:{minute}</span></time>
  </div>
  {r.tags.length>0&&<div className="entry-tags">{r.tags.map(tag=><button type="button" key={tag} onClick={()=>{if(onEdit)reveal();}}><TagMark catalog={catalog} name={tag} quantity={quantityOf(r.quantities,tag)}/></button>)}</div>}
  <div className={`entry-main ${onEdit?'is-editable':''}`}>
   <div ref={anchor} className="entry-content">
    {editControl}
   {r.note.trim()?<div className="bubble" {...tapHandlers} style={{backgroundColor:bubbleColors[score-1],backgroundImage:dark?undefined:`linear-gradient(180deg, color-mix(in srgb, ${bubbleColors[score-1]} 86%, #ffffff), ${bubbleColors[score-1]})`,color:'#242824',...(fx?{'--fx-glow':colors[score-1]} as React.CSSProperties:undefined)}}><p>{r.note}</p></div>:<span className="entry-rating-bar" {...tapHandlers} style={{background:colors[score-1],...(fx?{'--fx-glow':colors[score-1]} as React.CSSProperties:undefined)}} role="img" aria-label={`体調：${ratingLabels[score-1]}`}/>}
   </div>
  </div>
  {r.note.trim()&&<span className="sr-only">{ratingLabels[score-1]}</span>}
 </article>;
}
