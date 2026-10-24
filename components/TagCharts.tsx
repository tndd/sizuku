'use client';
import {useEffect,useState,useRef,useId,type CSSProperties} from 'react';
import {Plus,X,ArrowUp,ArrowDown,ChevronDown} from 'lucide-react';
import {readTagCharts,renameChartTag,moveTagChart,tagChartDays,formatTagChartValue,compactTagChartValue,tagChartColor,tagChartHeight,TAG_CHART_HEIGHT,type TagChart} from '../lib/tag-charts';
import type {RecordItem} from '../lib/model';
import type {Catalog} from '../lib/tags';

export function useTagCharts(demo:boolean){
 const key=demo?'sizuku-demo-tag-charts':'sizuku-tag-charts';
 const [stored,setStored]=useState<{key:string;charts:TagChart[]}>({key:'',charts:[]});
 const [error,setError]=useState('');
 useEffect(()=>{try{setStored({key,charts:readTagCharts(localStorage.getItem(key))});setError('');}catch{setStored({key,charts:[]});setError('グラフの表示設定を読み込めません。この画面では変更できます。');}},[key]);
 const charts=stored.key===key?stored.charts:[];
 function change(next:TagChart[]){
  setStored({key,charts:next});
  try{localStorage.setItem(key,JSON.stringify(next));setError('');}catch{setError('グラフの表示設定を保存できません。再読み込みすると元に戻ります。');}
 }
 return {charts,change,error,ready:stored.key===key,rename:(from:string,to:string)=>change(renameChartTag(charts,from,to))};
}

export default function TagCharts({charts,onChange,ready,error,tags,catalog,days,rowsFor}:{charts:TagChart[];onChange:(next:TagChart[])=>void;ready:boolean;error:string;tags:string[];catalog:Catalog;days:string[];rowsFor:(day:string)=>RecordItem[]}){
 const [adding,setAdding]=useState('');
 const available=tags.filter(tag=>!charts.some(chart=>chart.tag===tag));
 return <section className="tag-charts" aria-label="タグ別グラフ">
  <div className="tag-chart-add"><label>追加するタグ<select aria-label="グラフに追加するタグ" value={available.includes(adding)?adding:''} disabled={!ready||!available.length} onChange={event=>setAdding(event.target.value)}><option value="">タグを選択</option>{available.map(tag=><option key={tag}>{tag}</option>)}</select></label><button type="button" className="pill" disabled={!ready||!available.includes(adding)} onClick={()=>{onChange([...charts,{tag:adding,metric:'quantity'}]);setAdding('');}}><Plus size={16} aria-hidden="true"/>グラフを追加</button></div>
  {charts.length>0&&<p className="muted tag-charts-period">{days[0]} – {days.at(-1)} · 数量合計</p>}
  {error&&<p role="status">{error}</p>}
  {!charts.length&&<p className="muted">タグ別グラフはありません。見たいタグを追加できます。</p>}
  {charts.length>0&&<div className="tag-chart-dates" aria-label="グラフの日付"><span/><div className="fourteen-columns">{days.map(day=><span className="chart-date" key={day}>{Number(day.slice(-2))}</span>)}</div></div>}
  {charts.map((chart,index)=><TagChartCard key={chart.tag} chart={chart} index={index} total={charts.length} ready={ready} days={days} rowsFor={rowsFor} unit={catalog.tags.find(tag=>tag.name===chart.tag)?.unit} onUpdate={next=>onChange(charts.map((item,i)=>i===index?next:item))} onMove={direction=>onChange(moveTagChart(charts,index,direction))} onRemove={()=>onChange(charts.filter((_,i)=>i!==index))}/>)}
 </section>;
}

function TagChartCard({chart,index,total,ready,days,rowsFor,unit,onUpdate,onMove,onRemove}:{chart:TagChart;index:number;total:number;ready:boolean;days:string[];rowsFor:(day:string)=>RecordItem[];unit?:string;onUpdate:(chart:TagChart)=>void;onMove:(direction:-1|1)=>void;onRemove:()=>void}){
 const [editing,setEditing]=useState(false),[selectedDay,setSelectedDay]=useState<string|null>(null);
 const cardRef=useRef<HTMLElement>(null),editRef=useRef<HTMLButtonElement>(null);const id=useId();
 // Dismiss on click, not pointerdown: the settings panel sits in the card
 // flow, so closing it on pointerdown would shift the cards below before
 // the pending click lands and the click would miss its target.
 useEffect(()=>{if(!editing)return;function outside(event:MouseEvent){if(!cardRef.current?.contains(event.target as Node))setEditing(false);}document.addEventListener('click',outside);return()=>document.removeEventListener('click',outside);},[editing]);
 const values=tagChartDays(days,rowsFor,chart.tag,'quantity'),max=Math.max(...values.map(value=>value.value),0)||1;
 const [laneDays,setLaneDays]=useState<string[]>([]);
 const labelSignature=values.map(({day,value,hasRecords})=>`${day}:${hasRecords?compactTagChartValue(value):'—'}`).join('|');
 useEffect(()=>{
  const card=cardRef.current,graph=card?.querySelector('.tag-chart-scroll');if(!card||!graph)return;
  const measure=()=>{
   const columns=Array.from(card.querySelectorAll<HTMLElement>('.daily-column'));
   const pitch=columns.length>1?columns[1].getBoundingClientRect().x-columns[0].getBoundingClientRect().x:graph.getBoundingClientRect().width;
   if(pitch<=0)return;
   const next=columns.filter(column=>(column.querySelector('.chart-count')?.getBoundingClientRect().width??0)>pitch).map(column=>column.dataset.day!);
   setLaneDays(previous=>previous.join('|')===next.join('|')?previous:next);
  };
  measure();const observer=new ResizeObserver(measure);observer.observe(graph);return()=>observer.disconnect();
 },[labelSignature]);
 const hasLongLabels=laneDays.length>0;
 const close=()=>{setEditing(false);editRef.current?.focus();};
 const selected=values.find(value=>value.day===selectedDay);
 return <article ref={cardRef} className="chart-card tag-chart-card compact-tag-chart" aria-label={`${chart.tag}のグラフ`} style={{'--tag-chart-color':tagChartColor(chart),'--tag-chart-height':`${tagChartHeight(chart)}px`} as CSSProperties} onKeyDown={event=>{if(event.key==='Escape'){setSelectedDay(null);if(editing){event.stopPropagation();close();}}}}>
  <div className="tag-chart-heading"><h3><button ref={editRef} type="button" className="tag-chart-name" aria-label={`${chart.tag}のグラフを編集`} aria-expanded={editing} aria-controls={id} disabled={!ready} onClick={()=>setEditing(!editing)}><i className="tag-chart-color-dot" aria-hidden="true"/>{chart.tag}<ChevronDown size={14} className="tag-chart-chevron" aria-hidden="true"/></button></h3></div>
  <div className="tag-chart-scroll"><div className="tag-counts fourteen-columns">{values.map(({day,value,hasRecords},dayIndex)=>{
   const label=hasRecords?compactTagChartValue(value):'—',exact=hasRecords?`${formatTagChartValue(value)}${unit??''}`:'記録なし';
   const needsLane=laneDays.includes(day);
   const showLabel=!hasRecords||value>1;
   const labelElement=showLabel?<span className="chart-count" data-dense={label.length>2||undefined} data-long={needsLane||undefined} style={needsLane?{top:`${dayIndex%3*11}px`}:undefined} title={exact}>{label}</span>:null;
   return <button type="button" className="daily-column" key={day} data-day={day} aria-label={`${day}: ${hasRecords?`${value}${unit??''}`:'記録なし'}`} aria-expanded={selectedDay===day} onClick={()=>setSelectedDay(selectedDay===day?null:day)}><span className="count-track">{needsLane&&labelElement}<span className="tag-bar-stack" style={{height:`${value/max*(hasLongLabels?40:60)}%`}}>{!needsLane&&labelElement}<span className="count-bar"/></span></span></button>;
  })}</div></div>
  {selected&&<div className="tag-chart-value" role="status">{selected.day}: {selected.hasRecords?`${formatTagChartValue(selected.value)}${unit??''}`:'記録なし'}<button type="button" className="icon" aria-label="数量の詳細を閉じる" onClick={()=>setSelectedDay(null)}><X size={16} aria-hidden="true"/></button></div>}
  {editing&&<div id={id} className="tag-chart-settings" role="group" aria-label={`${chart.tag}のグラフ設定`}>
   <label>色<input type="color" aria-label={`${chart.tag}のグラフの色`} value={tagChartColor(chart)} onChange={event=>onUpdate({...chart,color:event.target.value})}/></label>
   <label>高さ<input type="range" aria-label={`${chart.tag}のグラフの高さ`} min={TAG_CHART_HEIGHT.min} max={TAG_CHART_HEIGHT.max} step={8} value={tagChartHeight(chart)} onChange={event=>onUpdate({...chart,height:Number(event.target.value)})}/><output>{tagChartHeight(chart)}px</output></label>
   <div className="tag-chart-actions"><button type="button" className="icon" aria-label={`${chart.tag}のグラフを上へ`} disabled={index===0} onClick={()=>onMove(-1)}><ArrowUp size={18}/></button><button type="button" className="icon" aria-label={`${chart.tag}のグラフを下へ`} disabled={index===total-1} onClick={()=>onMove(1)}><ArrowDown size={18}/></button><button type="button" className="pill" aria-label={`${chart.tag}のグラフを削除`} onClick={onRemove}>削除</button><button type="button" className="pill" onClick={close}>完了</button></div>
  </div>}
 </article>;
}
