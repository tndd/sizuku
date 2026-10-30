'use client';
import {useEffect,useRef} from 'react';
import {anchoredScroll,hasAppendedRecord,scrollPinAfterEvent,type ScrollLayout} from '../lib/journal-scroll';
import {heldJournalSpace} from '../lib/tag-modal-layout';

type ScrollControl={hold:()=>void;release:()=>void};
type Hold={scrollY:number;height:number;viewportTop:number;padding:number;minHeight:number;anchor:HTMLElement|null;anchorTop:number};

/** The composer owns viewport placement; the journal reserves its measured footprint. */
export function useJournalScroll(enabled:boolean,resetKey:string,totalRecords:number){
 const total=useRef(totalRecords);total.current=totalRecords;
 const control=useRef<ScrollControl|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  const chat=document.querySelector<HTMLElement>('.chat');
  const composer=document.querySelector<HTMLElement>('.composer-wrap');
  const main=chat?.closest('main');
  if(!chat||!composer||!main)return;
  let frame=0,previousTop:number|undefined,initial=true,pinned=true,followRecords=false;
  let settledLayout:ScrollLayout|undefined;
  let held:Hold|null=null,resuming:Hold|null=null;
  const layout=():ScrollLayout=>({width:window.innerWidth,height:window.innerHeight,composerTop:composer.getBoundingClientRect().top,documentHeight:document.documentElement.scrollHeight});
  const anchorDelta=(hold:Hold)=>hold.anchor?.isConnected?hold.anchor.getBoundingClientRect().top-hold.anchorTop-((window.visualViewport?.offsetTop??0)-hold.viewportTop):0;
  const update=()=>{
   if(held){
    const space=heldJournalSpace(held.padding,held.minHeight,held.height,window.innerHeight);
    chat.style.paddingBottom=`${space.padding}px`;chat.style.minHeight=`${space.minHeight}px`;
    // Keep the old reading point during browser scroll clamping and rotation reflow.
    const desired=held.anchor?.isConnected?window.scrollY+anchorDelta(held):held.scrollY;
    const max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
    const top=Math.max(0,Math.min(max,desired));if(Math.abs(window.scrollY-top)>.5)window.scrollTo({top,behavior:'instant'});
    return;
   }
   const rect=composer.getBoundingClientRect();
   const top=rect.top;
   const before=window.scrollY;
   const chatTop=chat.getBoundingClientRect().top+before;
   // rect includes the translated keyboard inset and the safe-area padding exactly once.
   chat.style.paddingBottom=`${Math.max(0,window.innerHeight-top)+12}px`;
   chat.style.minHeight=`${Math.max(0,window.innerHeight-chatTop)}px`;
   const max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
   if(resuming){
    // Rebase in this same hook instance, never turn resumption into initial navigation.
    const desired=pinned?max:resuming.anchor?.isConnected?window.scrollY+anchorDelta(resuming):resuming.scrollY;
    window.scrollTo({top:Math.max(0,Math.min(max,desired)),behavior:'instant'});
    resuming=null;followRecords=false;initial=false;
   }
   else if(initial||followRecords){window.scrollTo({top:max,behavior:'instant'});initial=false;followRecords=false;}
   else if(previousTop!==undefined&&(Math.abs(top-previousTop)>.5||settledLayout?.width!==window.innerWidth||settledLayout?.height!==window.innerHeight)){
    window.scrollTo({top:pinned?max:anchoredScroll(before,previousTop,top,max),behavior:'instant'});
   }
   previousTop=top;settledLayout=layout();
  };
  // schedule は「保留中のフレームを取り消して再登録」してはいけない。
  // コンポーザーの settle ループ（毎フレーム sizuku:composer-position を
  // 発火）とコンポーザーの ResizeObserver が同時に駆動すると、先に走る側の
  // 発火が、そのフレームで走るはずの update を毎回取り消し続け、
  // padding-bottom とピン留めの追随が数百ms 凍結する（実測で約370ms）。
  // その間は新しい記録の予約スペースが古い値のままになり、レールの線が
  // 一呼吸置いてからつながって見えた。保留中は追加登録せず、update が
  // 翌フレームに必ず走る形にする。
  const schedule=()=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=0;update();});};
  const actions:ScrollControl={
   hold:()=>{
    if(held)return;cancelAnimationFrame(frame);frame=0;
    const top=Math.max(window.visualViewport?.offsetTop??0,document.querySelector('header')?.getBoundingClientRect().bottom??0);
    const anchor=[...chat.querySelectorAll<HTMLElement>('[data-record-id]')].find(node=>node.getBoundingClientRect().bottom>top)??null;
    const style=getComputedStyle(chat);
    held={scrollY:window.scrollY,height:window.innerHeight,viewportTop:window.visualViewport?.offsetTop??0,padding:parseFloat(style.paddingBottom)||0,minHeight:parseFloat(style.minHeight)||0,anchor,anchorTop:anchor?.getBoundingClientRect().top??0};
    followRecords=false;schedule();
   },
   release:()=>{if(!held)return;resuming=held;held=null;schedule();},
  };
  control.current=actions;
  const observer=new ResizeObserver(schedule);observer.observe(composer);
  const trackScroll=()=>{if(held){schedule();return;}if(resuming)return;const current=layout();pinned=scrollPinAfterEvent(pinned,settledLayout,current,window.scrollY);};
  window.addEventListener('scroll',trackScroll,{passive:true});
  const recordSnapshot=()=>{
   const entries=chat.querySelectorAll<HTMLElement>(':scope>.day-section>.entry-wrap [data-record-id]');
   return {count:total.current,last:entries[entries.length-1]?.dataset.recordId};
  };
  let records=recordSnapshot();
  const mutations=new MutationObserver(()=>{
   const next=recordSnapshot();
   // Loading older history and changing controls must never become a jump to latest.
   if(!held&&hasAppendedRecord(records,next))followRecords=pinned;
   records=next;schedule();
  });
  // 記録の追加は日セクション（.day-section）の中で起きるため、子ツリーまで見る。
  mutations.observe(chat,{childList:true,subtree:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('sizuku:composer-position',schedule);
  schedule();
  return()=>{if(control.current===actions)control.current=null;cancelAnimationFrame(frame);observer.disconnect();mutations.disconnect();window.removeEventListener('scroll',trackScroll);window.removeEventListener('resize',schedule);window.removeEventListener('sizuku:composer-position',schedule);chat.style.removeProperty('padding-bottom');chat.style.removeProperty('min-height');};
 },[enabled,resetKey]);
 return control;
}
