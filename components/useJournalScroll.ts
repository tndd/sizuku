'use client';
import {useEffect,useRef} from 'react';
import {anchoredScroll,hasAppendedRecord,scrollPinAfterEvent,type ScrollLayout} from '../lib/journal-scroll';

/** The composer owns viewport placement; the journal reserves its measured footprint. */
export function useJournalScroll(enabled:boolean,resetKey:string,totalRecords:number){
 const total=useRef(totalRecords);total.current=totalRecords;
 useEffect(()=>{
  if(!enabled)return;
  const chat=document.querySelector<HTMLElement>('.chat');
  const composer=document.querySelector<HTMLElement>('.composer-wrap');
  const main=chat?.closest('main');
  if(!chat||!composer||!main)return;
  let frame=0,previousTop:number|undefined,initial=true,pinned=true,followRecords=false;
  let settledLayout:ScrollLayout|undefined;
  const layout=():ScrollLayout=>({width:window.innerWidth,height:window.innerHeight,composerTop:composer.getBoundingClientRect().top,documentHeight:document.documentElement.scrollHeight});
  const update=()=>{
   const rect=composer.getBoundingClientRect();
   const top=rect.top;
   const before=window.scrollY;
   const chatTop=chat.getBoundingClientRect().top+before;
   // rect includes the translated keyboard inset and the safe-area padding exactly once.
   chat.style.paddingBottom=`${Math.max(0,window.innerHeight-top)+12}px`;
   chat.style.minHeight=`${Math.max(0,window.innerHeight-chatTop)}px`;
   const max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
   if(initial||followRecords){window.scrollTo({top:max,behavior:'instant'});initial=false;followRecords=false;}
   else if(previousTop!==undefined&&(Math.abs(top-previousTop)>.5||settledLayout?.width!==window.innerWidth||settledLayout?.height!==window.innerHeight)){
    window.scrollTo({top:pinned?max:anchoredScroll(before,previousTop,top,max),behavior:'instant'});
   }
   previousTop=top;settledLayout=layout();
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update);};
  const observer=new ResizeObserver(schedule);observer.observe(composer);
  const trackScroll=()=>{const current=layout();pinned=scrollPinAfterEvent(pinned,settledLayout,current,window.scrollY);};
  window.addEventListener('scroll',trackScroll,{passive:true});
  const recordSnapshot=()=>{
   const entries=chat.querySelectorAll<HTMLElement>(':scope>.entry-wrap [data-record-id]');
   return {count:total.current,last:entries[entries.length-1]?.dataset.recordId};
  };
  let records=recordSnapshot();
  const mutations=new MutationObserver(()=>{
   const next=recordSnapshot();
   // Loading older history and changing controls must never become a jump to latest.
   if(hasAppendedRecord(records,next))followRecords=pinned;
   records=next;schedule();
  });
  mutations.observe(chat,{childList:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('sizuku:composer-position',schedule);
  schedule();
  return()=>{cancelAnimationFrame(frame);observer.disconnect();mutations.disconnect();window.removeEventListener('scroll',trackScroll);window.removeEventListener('resize',schedule);window.removeEventListener('sizuku:composer-position',schedule);chat.style.removeProperty('padding-bottom');chat.style.removeProperty('min-height');};
 },[enabled,resetKey]);
}
