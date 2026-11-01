'use client';
import {useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {modalViewport,type ModalViewport} from '../lib/tag-modal-layout';

const readViewport=()=>modalViewport(window.innerWidth,window.innerHeight,window.visualViewport);

/** The tag sheet owns real focus. Only its initial keyboard-dismissal movement is eased. */
export function useTagPickerModal(open:boolean,onClose:()=>void){
 const sheet=useRef<HTMLElement>(null),layer=useRef<HTMLDivElement>(null),opener=useRef<HTMLButtonElement|null>(null);
 const initial=useRef<ModalViewport|null>(null),wasOpen=useRef(false),composing=useRef(false),close=useRef(onClose);
 close.current=onClose;
 const [viewport,setViewport]=useState<ModalViewport|null>(null),[layoutHeight,setLayoutHeight]=useState<number|null>(null),[settling,setSettling]=useState(false);
 const enterLive=useRef<((animate:boolean)=>void)|null>(null);
 function prepare(button:HTMLButtonElement){opener.current=button;initial.current=readViewport();setViewport(initial.current);setLayoutHeight(window.innerHeight);setSettling(false);}
 useLayoutEffect(()=>{
  if(!open){
   if(wasOpen.current){wasOpen.current=false;const button=opener.current;if(button?.isConnected&&!button.disabled)button.focus({preventScroll:true});}
   return;
  }
  wasOpen.current=true;composing.current=false;
  const node=sheet.current,overlay=layer.current;if(!node||!overlay)return;
  const start=initial.current??readViewport(),layoutWidth=window.innerWidth,started=performance.now();
  let opening=true,quiet:ReturnType<typeof setTimeout>|undefined,deadline:ReturnType<typeof setTimeout>|undefined,animation:ReturnType<typeof setTimeout>|undefined;
  const clearTimers=()=>{clearTimeout(quiet);clearTimeout(deadline);clearTimeout(animation);};
  const live=(animate:boolean)=>{opening=false;clearTimeout(quiet);clearTimeout(deadline);setSettling(animate);setLayoutHeight(window.innerHeight);setViewport(readViewport());clearTimeout(animation);if(animate)animation=setTimeout(()=>setSettling(false),200);};
  enterLive.current=live;
  const changed=()=>{
   setLayoutHeight(window.innerHeight);
   const next=readViewport();
   if(!opening){setViewport(next);return;}
   if(window.innerWidth!==layoutWidth||Math.abs(next.width-start.width)>1||Math.abs(next.scale-start.scale)>.01){live(false);return;}
   clearTimeout(quiet);quiet=setTimeout(()=>live(true),Math.max(120,250-(performance.now()-started)));
  };
  quiet=setTimeout(()=>live(true),250);deadline=setTimeout(()=>live(true),700);
  const focusClose=()=>{const target=node.querySelector<HTMLButtonElement>('[data-picker-close]');if(target)target.focus({preventScroll:true});else node.focus({preventScroll:true});};
  const containFocus=(event:FocusEvent)=>{if(event.target instanceof Node&&!node.contains(event.target)&&!(event.target instanceof Element&&event.target.closest('[data-sheet-rating-menu],[data-sheet-datetime]')))focusClose();};
  const stopBackdropScroll=(event:Event)=>{if(event.target instanceof Node&&!node.contains(event.target))event.preventDefault();};
  document.addEventListener('focusin',containFocus);
  overlay.addEventListener('wheel',stopBackdropScroll,{passive:false});overlay.addEventListener('touchmove',stopBackdropScroll,{passive:false});
  window.addEventListener('resize',changed);window.visualViewport?.addEventListener('resize',changed);window.visualViewport?.addEventListener('scroll',changed);
  focusClose();
  return()=>{clearTimers();enterLive.current=null;document.removeEventListener('focusin',containFocus);overlay.removeEventListener('wheel',stopBackdropScroll);overlay.removeEventListener('touchmove',stopBackdropScroll);window.removeEventListener('resize',changed);window.visualViewport?.removeEventListener('resize',changed);window.visualViewport?.removeEventListener('scroll',changed);};
 },[open]);
 function onKeyDown(event:ReactKeyboardEvent<HTMLElement>){
  if(event.key==='Escape'){
   event.stopPropagation();
   if(composing.current||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
   event.preventDefault();close.current();return;
  }
  if(event.key!=='Tab'||!sheet.current)return;
  const items=[...sheet.current.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],summary,[tabindex]')].filter(node=>node.tabIndex>=0&&!node.matches(':disabled')&&node.getClientRects().length>0);
  const first=items[0],last=items.at(-1),active=document.activeElement;
  if(!first){event.preventDefault();sheet.current.focus({preventScroll:true});}
  else if(event.shiftKey&&(active===first||!sheet.current.contains(active))){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&(active===last||!sheet.current.contains(active))){event.preventDefault();first.focus();}
 }
 const style:CSSProperties|undefined=viewport?{'--picker-left':`${viewport.left+viewport.width/2}px`,'--picker-bottom':`${Math.max(0,(layoutHeight??viewport.height)-viewport.top-viewport.height)}px`,'--picker-width':`${viewport.width}px`,'--picker-height':`${Math.max(0,viewport.height-16)}px`} as CSSProperties:undefined;
 return {sheet,layer,prepare,style,settling,onKeyDown,onCompositionStart:()=>{composing.current=true;},onCompositionEnd:()=>{composing.current=false;},onFocusCapture:(event:React.FocusEvent<HTMLElement>)=>{if(event.target.matches('input,textarea,select,[contenteditable="true"]'))enterLive.current?.(false);}};
}
