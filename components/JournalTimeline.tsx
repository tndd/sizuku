'use client';
import {useEffect,useId,useRef,useState} from 'react';
import type {RecordItem} from '../lib/model';
import {timelineConnection} from '../lib/timeline';

type Segment={id:string;y1:number;y2:number;x:number;from:string;to:string;kind:'solid'|'dotted'};
export default function JournalTimeline({records,container,dayOf}:{records:RecordItem[];container:React.RefObject<HTMLElement|null>;dayOf:(record:RecordItem)=>string}) {
 const [geometry,setGeometry]=useState<{width:number;height:number;segments:Segment[]}>({width:0,height:0,segments:[]});
 const frame=useRef(0);
 const gradientId=useId();
 // The parent container ref is attached after child layout effects on first mount.
 useEffect(()=>{
  const root=container.current;
  if(!root)return;
  const update=()=>{
   const bounds=root.getBoundingClientRect();
   const markers=Array.from(root.querySelectorAll<HTMLElement>('.timeline-dot'));
   const segments:Segment[]=[];
   for(let i=1;i<Math.min(markers.length,records.length);i++){
    // 表示は新しい順なので、隣接ペアは時系列（下の記録が前、上の記録が後）に直して判定する。
    const kind=timelineConnection(records[i],records[i-1],dayOf);
    if(!kind)continue;
    const a=markers[i-1].getBoundingClientRect(),b=markers[i].getBoundingClientRect();
    const y1=a.top+a.height/2-bounds.top,y2=b.top+b.height/2-bounds.top;
    if(y2<=y1)continue;
    const colorOf=(m:HTMLElement)=>getComputedStyle(m).backgroundColor;
    segments.push({kind,id:records[i-1].id+':'+records[i].id,x:a.left+a.width/2-bounds.left,y1,y2,from:colorOf(markers[i-1]),to:colorOf(markers[i])});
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
 },[records,container,dayOf]);
 return <svg className="journal-timeline-overlay" width="100%" height="100%" preserveAspectRatio="none" viewBox={`0 0 ${Math.max(1,geometry.width)} ${Math.max(1,geometry.height)}`} aria-hidden="true">
  <defs>{geometry.segments.map((line,i)=><linearGradient id={`${gradientId}-${i}`} key={line.id} gradientUnits="userSpaceOnUse" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2}><stop offset="0%" stopColor={line.from}/><stop offset="38%" stopColor={line.from}/><stop offset="62%" stopColor={line.to}/><stop offset="100%" stopColor={line.to}/></linearGradient>)}</defs>
  {geometry.segments.map((line,i)=><g key={line.id} data-connection={line.kind}>
   {line.kind==='solid'&&<line className="timeline-backing" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2} stroke="var(--bg)" strokeWidth="7.5" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>}
   <line className="timeline-connection" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2} stroke={line.kind==='solid'?`url(#${gradientId}-${i})`:'var(--muted)'} strokeWidth={line.kind==='solid'?'3.5':'1.5'} strokeOpacity={line.kind==='solid'?1:.35} strokeDasharray={line.kind==='dotted'?'1 5':undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
  </g>)}
 </svg>;
}
