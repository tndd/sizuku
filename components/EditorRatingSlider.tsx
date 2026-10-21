'use client';
import {useEffect,useRef,useState} from 'react';
import {ratingLabels} from '../lib/model';

export function useAnimatedRating(target:number,enabled=true){
 const [value,setValue]=useState(target),current=useRef(target);
 useEffect(()=>{
  if(!enabled)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){current.current=target;setValue(target);return;}
  const from=current.current;let frame=0,start:number|undefined;
  function tick(now:number){start??=now;const t=Math.min(1,(now-start)/180);current.current=from+(target-from)*(1-(1-t)**3);setValue(current.current);if(t<1)frame=requestAnimationFrame(tick);}
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[target,enabled]);
 return value;
}

// Keep the browser-native solid track, circular thumb and rating accent. Only
// the decorative range animates; the accessible range and saved value update immediately.
export default function EditorRatingSlider({value,onChange,colors,disabled=false}:{value:number;onChange:(value:number)=>void;colors:string[];disabled?:boolean}){
 const visual=useAnimatedRating(value);
 return <span className="editor-native-slider">
  <input className="editor-range-visual" aria-hidden="true" tabIndex={-1} type="range" min="1" max="5" step="any" value={visual} readOnly style={{accentColor:colors[value-1]}}/>
  <input id="editor-rating-input" className="editor-range-input" type="range" min="1" max="5" step="1" aria-label="編集する体調" aria-valuetext={ratingLabels[value-1]} disabled={disabled} value={value} style={{accentColor:colors[value-1]}} onChange={e=>{const next=e.currentTarget.valueAsNumber;if(!disabled&&Number.isInteger(next)&&next>=1&&next<=5)onChange(next);}}/>
 </span>;
}
