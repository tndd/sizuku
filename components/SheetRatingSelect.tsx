'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ratingLabels} from '../lib/model';
import {Gauge,useAnimatedRating,blend} from './JournalComposer';

// The tag sheet reuses the composer's meter button (dial-button + Gauge),
// but opens a drop-up list rather than the slider popover. Choosing a value
// writes to the same rating state the composer posts with, so the sheet and
// the meter beside the input never disagree. The list is portaled out of the
// sheet because the sheet scroll-clips anything extending above its top edge;
// it is anchored to the button's viewport position instead. The dial animates
// through the composer's own useAnimatedRating/blend pair, so a change (a
// pick here, or the reset to ふつう after posting) sweeps the needle and
// fill color exactly like the meter beside the input.
export default function SheetRatingSelect({rating,onRating,colors,disabled=false}:{rating:number;onRating:(rating:number)=>void;colors:string[];disabled?:boolean}){
 const [open,setOpen]=useState(false),[anchor,setAnchor]=useState<{right:number;bottom:number}|null>(null);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null);
 const value=useAnimatedRating(rating),color=blend(colors,value);
 useEffect(()=>{
  if(!open)return;
  const dismiss=()=>setOpen(false);
  function outside(e:PointerEvent){const target=e.target as Node;if(root.current&&!root.current.contains(target)&&!menu.current?.contains(target))setOpen(false);}
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('scroll',dismiss,true);
  window.addEventListener('resize',dismiss);
  return ()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('scroll',dismiss,true);window.removeEventListener('resize',dismiss);};
 },[open]);
 function close(focus:boolean){setOpen(false);if(focus)trigger.current?.focus({preventScroll:true});}
 function toggle(){
  if(open){setOpen(false);return;}
  const rect=trigger.current?.getBoundingClientRect();if(!rect)return;
  setAnchor({right:Math.max(8,window.innerWidth-rect.right),bottom:window.innerHeight-rect.top+8});
  setOpen(true);
 }
 function choose(next:number){onRating(next);close(true);}
 function trapTab(e:React.KeyboardEvent){
  if(e.key!=='Tab'||!menu.current||!trigger.current)return;
  const items=[trigger.current,...menu.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  const first=items[0],last=items[items.length-1],active=document.activeElement;
  if(e.shiftKey&&active===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
 }
 return <div ref={root} className="sheet-rating" onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();close(true);}}}>
  <span className="sheet-rating-label" aria-hidden="true">体調</span>
  <button type="button" ref={trigger} className="dial-button" disabled={disabled} aria-label={`体調を選択：${ratingLabels[rating-1]}`} aria-expanded={open} aria-controls="sheet-rating-menu" onClick={toggle}><Gauge value={value} color={color}/></button>
  {open&&anchor&&createPortal(<div ref={menu} id="sheet-rating-menu" data-sheet-rating-menu className="sheet-rating-menu" role="group" aria-label="体調の選択" style={{right:anchor.right,bottom:anchor.bottom}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close(true);}else trapTab(e);}}>
   {ratingLabels.map((label,i)=><button type="button" key={label} aria-pressed={rating===i+1} disabled={disabled} onClick={()=>choose(i+1)}><span className="sheet-rating-dot" style={{background:`var(--mood-${i+1})`}} aria-hidden="true"/>{label}{rating===i+1&&<span className="sheet-rating-check" aria-hidden="true">✓</span>}</button>)}
  </div>,document.body)}
 </div>;
}
