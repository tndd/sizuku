'use client';
import {useEffect,useState} from 'react';
import {Plus,X} from 'lucide-react';
import {readTagCharts,renameChartTag,tagChartDays,formatTagChartValue,type TagChart} from '../lib/tag-charts';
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
 const update=(index:number,patch:Partial<TagChart>)=>onChange(charts.map((chart,i)=>i===index?{...chart,...patch}:chart));
 return <section className="tag-charts" aria-label="タグ別グラフ">
  <div className="tag-chart-add"><label>追加するタグ<select aria-label="グラフに追加するタグ" value={available.includes(adding)?adding:''} disabled={!ready||!available.length} onChange={event=>setAdding(event.target.value)}><option value="">タグを選択</option>{available.map(tag=><option key={tag}>{tag}</option>)}</select></label><button type="button" className="pill" disabled={!ready||!available.includes(adding)} onClick={()=>{onChange([...charts,{tag:adding,metric:'quantity'}]);setAdding('');}}><Plus size={16} aria-hidden="true"/>グラフを追加</button></div>
  <p className="footnote">表示するタグと集計方法は、このブラウザーに保存します。カレンダーの絞り込みとは独立しています。</p>
  {error&&<p role="status">{error}</p>}
  {!charts.length&&<p className="muted">タグ別グラフはありません。見たいタグを追加できます。</p>}
  {charts.map((chart,index)=>{
   const values=tagChartDays(days,rowsFor,chart.tag,chart.metric),max=Math.max(1,...values.map(value=>value.value));
   const format=formatTagChartValue;
   const chartWidth=Math.max(420,14*(Math.max(...values.map(({value})=>format(value).length))*8+12)+13*8);
   const unit=chart.metric==='quantity'?catalog.tags.find(tag=>tag.name===chart.tag)?.unit:'回';
   return <article className="chart-card tag-chart-card" key={chart.tag} aria-label={`${chart.tag}のグラフ`}>
    <div className="tag-chart-heading"><h3>{chart.tag}</h3><button type="button" className="icon" aria-label={`${chart.tag}のグラフを削除`} onClick={()=>onChange(charts.filter((_,i)=>i!==index))}><X size={18} aria-hidden="true"/></button></div>
    <select aria-label={`${chart.tag}のグラフのタグ`} value={chart.tag} onChange={event=>update(index,{tag:event.target.value})}>
     {!tags.includes(chart.tag)&&<option value={chart.tag}>{chart.tag}（現在のタグ一覧にありません）</option>}
     {tags.map(tag=><option key={tag} disabled={tag!==chart.tag&&charts.some(other=>other.tag===tag)}>{tag}</option>)}
    </select>
    <div className="metric-options" role="group" aria-label={`${chart.tag}の集計方法`}><button type="button" aria-pressed={chart.metric==='entries'} className={chart.metric==='entries'?'active':''} onClick={()=>update(index,{metric:'entries'})}>記録回数</button><button type="button" aria-pressed={chart.metric==='quantity'} className={chart.metric==='quantity'?'active':''} onClick={()=>update(index,{metric:'quantity'})}>数量合計</button></div>
    <p className="muted tag-chart-period">{days[0]} – {days.at(-1)} · {chart.metric==='quantity'?'数量合計':'記録回数'}{unit?`（${unit}）`:''}</p>
    <div className="tag-chart-scroll"><div className="tag-counts fourteen-columns" style={{minWidth:chartWidth}}>{values.map(({day,value,hasRecords})=><div className="daily-column" key={day} aria-label={`${day}: ${hasRecords?`${value}${unit??''}`:'記録なし'}`}><div className="count-track"><div className="tag-bar-stack" style={{height:`${value/max*70}%`}}><span className="chart-count" title={hasRecords?String(value):'記録なし'}>{hasRecords?format(value):'—'}</span><div className="count-bar"/></div></div><span className="chart-date">{Number(day.slice(-2))}</span></div>)}</div></div>
    <p className="footnote">数量未指定のタグは1。0はその日のタグ集計が0、— はその日の記録なし。</p>
   </article>;
  })}
 </section>;
}
