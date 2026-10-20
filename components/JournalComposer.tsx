'use client';
import {useEffect,useRef,useState} from 'react';
import {Plus,ArrowUp} from 'lucide-react';
import type {Catalog} from '../lib/tags';
import {ratingLabels} from '../lib/model';
import {TagMark,quantityOf} from './TagControls';

function useAnimatedRating(target:number){
 const [value,setValue]=useState(target),current=useRef(target);
 useEffect(()=>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){current.current=target;setValue(target);return;}
  const from=current.current;let frame=0,start:number|undefined;
  function tick(now:number){start??=now;const t=Math.min(1,(now-start)/320);current.current=from+(target-from)*(1-(1-t)**3);setValue(current.current);if(t<1)frame=requestAnimationFrame(tick);}
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[target]);
 return value;
}

function blend(colors:string[],value:number){const low=Math.floor(value)-1,high=Math.min(4,low+1),f=value-Math.floor(value);return '#'+colors[low].slice(1).match(/../g)!.map((v,i)=>Math.round(parseInt(v,16)*(1-f)+parseInt(colors[high].slice(i*2+1,i*2+3),16)*f).toString(16).padStart(2,'0')).join('');}

function Gauge({value,color}:{value:number;color:string}){
 const arc=(value-1)/4*270,angle=135+arc;
 return <svg className="mood-gauge" viewBox="0 0 40 40" aria-hidden="true" data-value={value} data-angle={angle}>
  <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="3.5" pathLength="360" strokeDasharray="270 360" transform="rotate(135 20 20)"/>
  <circle className="gauge-fill" cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" pathLength="360" strokeDasharray={`${arc} 360`} transform="rotate(135 20 20)"/>
  <g className="gauge-needle" transform={`rotate(${angle+90} 20 20)`} fill="currentColor"><path d="M20 10.5L22.4 20.5L17.6 20.5Z"/><circle cx="20" cy="20" r="2" fill="currentColor" stroke="none"/></g>
 </svg>;
}

type Props={note:string;onNote:(note:string)=>void;chosen:string[];onChosen:(chosen:string[])=>void;quantities:Record<string,number>;onQuantities:(q:Record<string,number>)=>void;catalog:Catalog;rating:number;ratingSelected:boolean;onRating:(rating:number)=>void;colors:string[];bubbleColors:string[];onSend:()=>void;onPicker:()=>void;disabled:boolean;canSend:boolean;demo:boolean;status:string};
export default function JournalComposer({note,onNote,chosen,onChosen,quantities,onQuantities,catalog,rating,ratingSelected,onRating,colors,bubbleColors,onSend,onPicker,disabled,canSend,demo,status}:Props){
 const [editing,setEditing]=useState(false),[dial,setDial]=useState(false),[keyboardOffset,setKeyboardOffset]=useState(0),[ratingRequired,setRatingRequired]=useState(false);
 const wrap=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null),trigger=useRef<HTMLButtonElement>(null),popover=useRef<HTMLDivElement>(null);
 const value=useAnimatedRating(rating),color=blend(colors,value);
 function submit(){if(!canSend)return;if(!ratingSelected){input.current?.blur();setEditing(false);setRatingRequired(true);setDial(true);return;}setRatingRequired(false);setDial(false);onSend();}
 useEffect(()=>{if(dial&&ratingRequired)popover.current?.querySelector<HTMLInputElement>('input')?.focus({preventScroll:true});},[dial,ratingRequired]);
 useEffect(()=>{
  const viewport=window.visualViewport;
  // Browser chrome and pinch zoom also resize the visual viewport. Only follow a keyboard-sized inset while this input is focused.
  const app=wrap.current?.closest<HTMLElement>('.app');
  const update=()=>{const inset=viewport?Math.max(0,window.innerHeight-viewport.height-Math.max(0,viewport.offsetTop)):0;const offset=document.activeElement===input.current&&!!viewport&&Math.abs(viewport.scale-1)<.02&&inset>120?inset:0;setKeyboardOffset(offset);app?.style.setProperty('--journal-keyboard-offset',`${offset}px`);};
  let frame=0,until=0;
  function settle(){update();if(performance.now()<until)frame=requestAnimationFrame(settle);}
  function follow(){cancelAnimationFrame(frame);until=performance.now()+700;settle();}
  update();viewport?.addEventListener('resize',follow);viewport?.addEventListener('scroll',follow);window.addEventListener('resize',follow);
  function outside(e:MouseEvent){if(!(e.target instanceof Node))return;if(!popover.current?.contains(e.target)&&!trigger.current?.contains(e.target))setDial(false);if(!wrap.current?.contains(e.target)){input.current?.blur();setEditing(false);}}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){input.current?.blur();setEditing(false);if(dial){setDial(false);trigger.current?.focus();}}}
  document.addEventListener('click',outside);input.current?.addEventListener('focus',follow);input.current?.addEventListener('blur',follow);
  const textarea=input.current;window.addEventListener('keydown',escape);
  return()=>{cancelAnimationFrame(frame);viewport?.removeEventListener('resize',follow);viewport?.removeEventListener('scroll',follow);window.removeEventListener('resize',follow);document.removeEventListener('click',outside);textarea?.removeEventListener('focus',follow);textarea?.removeEventListener('blur',follow);window.removeEventListener('keydown',escape);app?.style.removeProperty('--journal-keyboard-offset');};
 },[dial]);
 return <div ref={wrap} data-rating-selected={ratingSelected} className={`composer-wrap ${editing?'is-editing':''}`} style={{'--keyboard-offset':`${keyboardOffset}px`,'--rating':color,'--send-fill':bubbleColors[rating-1]} as React.CSSProperties}>
  {chosen.length>0&&<div className="chosen-tags">{chosen.map(t=><button type="button" disabled={disabled} key={t} aria-label={`${t}を外す`} onClick={()=>{onChosen(chosen.filter(x=>x!==t));const q={...quantities};delete q[t];onQuantities(q);}}><TagMark catalog={catalog} name={t} quantity={quantityOf(quantities,t)}/></button>)}</div>}
  <div className="composer">
   <textarea ref={input} rows={1} maxLength={4000} placeholder="ひとことを記録" aria-label="記録するひとこと" disabled={disabled} value={note} onFocus={()=>setEditing(true)} onBlur={e=>{if(!wrap.current?.contains(e.relatedTarget))setEditing(false);}} onChange={e=>onNote(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();submit();}}}/>
   <div className="composer-actions"><button type="button" className="icon plus" disabled={disabled} aria-label="タグを選択" onClick={()=>{input.current?.blur();setEditing(false);setDial(false);onPicker();}}><Plus size={18} strokeWidth={2} aria-hidden="true"/></button><div className="right-actions">
    <div className="dial-container"><button type="button" ref={trigger} className="dial-button" disabled={disabled} aria-label={`体調を選択：${ratingLabels[rating-1]}`} aria-expanded={dial} aria-controls="mood-picker" onClick={()=>setDial(!dial)}><Gauge value={value} color={color}/></button>
     {dial&&<div ref={popover} id="mood-picker" className="dial-popover" style={{'--mood-gradient':`linear-gradient(to right,${colors.join(',')})`} as React.CSSProperties} role="group" aria-label="体調の選択"><div className="mood-heading"><strong aria-live="polite">{ratingLabels[rating-1]}</strong><button className="mood-close" aria-label="体調の選択を閉じる" onClick={()=>{setDial(false);trigger.current?.focus();}}>×</button></div>
      {ratingRequired&&!ratingSelected&&<p className="rating-required" role="status">体調を選んでから送信してください</p>}<div className="mood-track"><div className="mood-track-visual"><span className="mood-thumb" style={{left:`${(value-1)/4*100}%`,background:color}}/></div><input className="mood-range" disabled={disabled} aria-label="体調" aria-valuetext={ratingLabels[rating-1]} type="range" min="1" max="5" step="1" value={rating} onChange={e=>onRating(Number(e.target.value))} onPointerUp={e=>onRating(Number(e.currentTarget.value))} onKeyUp={e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','Enter'].includes(e.key))onRating(Number(e.currentTarget.value));}}/></div>
     </div>}
    </div><button type="button" className="send" aria-label="記録を送信" disabled={!canSend} onClick={e=>{e.stopPropagation();submit();}}><ArrowUp size={18} strokeWidth={2.5} aria-hidden="true"/></button>
   </div></div>
  </div>
  <p className="composer-note">{demo?'デモ閲覧中':status?`この端末に保存 · ${status}`:chosen.length&&!note.trim()?'タグだけで記録できます':'この端末に保存 · Shift＋Enterで改行'}</p>
 </div>;
}
