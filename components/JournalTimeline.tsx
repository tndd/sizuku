'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import type {RecordItem} from '../lib/model';

type Segment={id:string;y1:number;y2:number;x:number;from:string;to:string};
export default function JournalTimeline({records,container}:{records:RecordItem[];container:React.RefObject<HTMLElement|null>}) {
 const [geometry,setGeometry]=useState<{width:number;height:number;segments:Segment[]}>({width:0,height:0,segments:[]});
 const frame=useRef(0);
 useLayoutEffect(()=>{
  const root=container.current;
  if(!root)return;
  const update=()=>{
   const bounds=root.getBoundingClientRect();
   const markers=Array.from(root.querySelectorAll<HTMLElement>('.timeline-dot'));
   const segments:Segment[]=[];
   for(let i=1;i<Math.min(markers.length,records.length);i++){
    const elapsed=Date.parse(records[i].at)-Date.parse(records[i-1].at);
    if(!Number.isFinite(elapsed)||elapsed<0||elapsed>3*60*60*1000)continue;
    const a=markers[i-1].getBoundingClientRect(),b=markers[i].getBoundingClientRect();
    const y1=a.top+a.height/2-bounds.top,y2=b.top+b.height/2-bounds.top;
    if(y2<=y1)continue;
    const colorOf=(m:HTMLElement)=>getComputedStyle(m).backgroundColor;
    segments.push({id:records[i-1].id+':'+records[i].id,x:a.left+a.width/2-bounds.left,y1,y2,from:colorOf(markers[i-1]),to:colorOf(markers[i])});
   }
   setGeometry({width:root.clientWidth,height:root.scrollHeight,segments});
  };
  const schedule=()=>{cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(update);};
  const observer=new ResizeObserver(schedule);
  observer.observe(root);
  root.querySelectorAll('.entry-wrap').forEach(el=>observer.observe(el));
  schedule();
  window.addEventListener('resize',schedule);
  return()=>{observer.disconnect();window.removeEventListener('resize',schedule);cancelAnimationFrame(frame.current);};
 },[records,container]);
 return <svg className="journal-timeline-overlay" width="100%" height="100%" preserveAspectRatio="none" viewBox={`0 0 ${Math.max(1,geometry.width)} ${Math.max(1,geometry.height)}`} aria-hidden="true">
  <defs>{geometry.segments.map((line,i)=><linearGradient id={`journal-gradient-${i}`} key={line.id} gradientUnits="userSpaceOnUse" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2}><stop offset="0%" stopColor={line.from}/><stop offset="38%" stopColor={line.from}/><stop offset="62%" stopColor={line.to}/><stop offset="100%" stopColor={line.to}/></linearGradient>)}</defs>
  {geometry.segments.map((line,i)=><line key={line.id} x1={line.x} y1={line.y1} x2={line.x} y2={line.y2} stroke={`url(#journal-gradient-${i})`} strokeWidth="3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>)}
 </svg>;
}
