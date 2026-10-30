'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import type {RecordItem} from '../lib/model';
import {timelineConnection} from '../lib/timeline';

type Segment={id:string;y1:number;y2:number;x:number;from:string;to:string;kind:'solid'|'dotted'};
export default function JournalTimeline({records,container,dayOf}:{records:RecordItem[];container:React.RefObject<HTMLElement|null>;dayOf:(record:RecordItem)=>string}) {
 const [segments,setSegments]=useState<Segment[]>([]);
 const frame=useRef(0);
 const svg=useRef<SVGSVGElement|null>(null);
 const gradientId=useId();
 const measure=(root:HTMLElement)=>{
  const bounds=root.getBoundingClientRect();
  const markers=Array.from(root.querySelectorAll<HTMLElement>('.timeline-dot'));
  const next:Segment[]=[];
  for(let i=1;i<Math.min(markers.length,records.length);i++){
   // 表示は古い順なので、隣接ペアはそのまま時系列（上が前、下が後）で判定する。
   const kind=timelineConnection(records[i-1],records[i],dayOf);
   if(!kind)continue;
   const a=markers[i-1].getBoundingClientRect(),b=markers[i].getBoundingClientRect();
   const y1=a.top+a.height/2-bounds.top,y2=b.top+b.height/2-bounds.top;
   if(y2<=y1)continue;
   const colorOf=(m:HTMLElement)=>getComputedStyle(m).backgroundColor;
   next.push({kind,id:records[i-1].id+':'+records[i].id,x:a.left+a.width/2-bounds.left,y1,y2,from:colorOf(markers[i-1]),to:colorOf(markers[i])});
  }
  setSegments(next);
 };
 // 記録の並びが変わったときは、描画前のレイアウト確定の時点で同期的に測る。
 // 描画後に走る useEffect + rAF 経由だと、記録だけが先に描かれて線が
 // 1〜2フレーム遅れて現れる（追加のたびに画面が一段階遅れて完成する）。
 // 初回マウントでは親の container ref が子のレイアウト効果より後に付くため、
 // その場合は自分の svg の親要素（container が指す section そのもの）から測る。
 useLayoutEffect(()=>{
  const root=container.current??svg.current?.parentElement??null;
  if(root)measure(root);
 },[records,container,dayOf]);
 // 描画後のずれ（フォント読み込みや表示の変化で記録の高さが動く場合）は、
 // 従来どおり ResizeObserver + rAF で追随する。
 useEffect(()=>{
  const root=container.current;
  if(!root)return;
  const schedule=()=>{cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(()=>measure(root));};
  const observer=new ResizeObserver(schedule);
  observer.observe(root);
  root.querySelectorAll('.entry-wrap').forEach(el=>observer.observe(el));
  schedule();
  window.addEventListener('resize',schedule);
  return()=>{observer.disconnect();window.removeEventListener('resize',schedule);cancelAnimationFrame(frame.current);};
 },[records,container,dayOf]);
 // 座標は viewBox を介さず、section 左上を原点とする実ピクセルで直接描く。
 // viewBox 方式だと、計測した scrollHeight と表示時の section 高さが少しでも
 // 食い違うと SVG 全体が縦に伸縮し、下端ほど線の終端がドットから外れる。
 // 計測時点の高さは送信前後のコンポーザーの高さの揺れ（padding-bottom の
 // 一時的な増減）で容易に古くなるうえ、その変化は ResizeObserver の
 // 既定の content-box 観測では検知できないため、ずれたまま残り続けた。
 return <svg ref={svg} className="journal-timeline-overlay" width="100%" height="100%" aria-hidden="true">
  <defs>{segments.map((line,i)=><linearGradient id={`${gradientId}-${i}`} key={line.id} gradientUnits="userSpaceOnUse" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2}><stop offset="0%" stopColor={line.from}/><stop offset="38%" stopColor={line.from}/><stop offset="62%" stopColor={line.to}/><stop offset="100%" stopColor={line.to}/></linearGradient>)}</defs>
  {segments.map((line,i)=><g key={line.id} data-connection={line.kind}>
   {line.kind==='solid'&&<line className="timeline-backing" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2} stroke="var(--bg)" strokeWidth="7.5" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>}
   <line className="timeline-connection" x1={line.x} y1={line.y1} x2={line.x} y2={line.y2} stroke={line.kind==='solid'?`url(#${gradientId}-${i})`:'var(--muted)'} strokeWidth={line.kind==='solid'?'3.5':'1.5'} strokeOpacity={line.kind==='solid'?1:.35} strokeDasharray={line.kind==='dotted'?'1 5':undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
  </g>)}
 </svg>;
}
