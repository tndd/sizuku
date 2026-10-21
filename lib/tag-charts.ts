import {tagValue, type RecordItem} from './model.ts';
export type TagChart = {tag:string; metric:'quantity'};
/** Display preferences only; never part of the journal archive or sync payload. */
export function readTagCharts(raw:string|null):TagChart[] {
 try {
  const value:unknown=JSON.parse(raw??'[]');
  if(!Array.isArray(value))return [];
  const seen=new Set<string>();
  return value.flatMap(item=>{
   if(!item||typeof item.tag!=='string'||!item.tag.trim()||item.tag.length>30||seen.has(item.tag))return [];
   seen.add(item.tag);
   return [{tag:item.tag,metric:'quantity' as const}];
  }).slice(0,1000);
 }catch{return [];}
}
export function renameChartTag(charts:TagChart[],from:string,to:string):TagChart[]{
 return readTagCharts(JSON.stringify(charts.map(chart=>chart.tag===from?{...chart,tag:to}:chart)));
}
export function tagChartDays(days:string[], rowsFor:(day:string)=>RecordItem[], tag:string,metric:'entries'|'quantity'){
 return days.map(day=>{const rows=rowsFor(day);return {day,value:tagValue(rows,tag,metric),hasRecords:rows.length>0};});
}

export function formatTagChartValue(value:number):string {
 const scientific=value!==0&&(Math.abs(value)<0.000001||Math.abs(value)>=1e12);
 return new Intl.NumberFormat('ja-JP',{maximumSignificantDigits:12,notation:scientific?'scientific':'standard'}).format(value);
}

/** Reorder only browser display preferences, retaining each card's settings. */
export function moveTagChart(charts:TagChart[],index:number,direction:-1|1):TagChart[]{
 const target=index+direction;
 if(!Number.isInteger(index)||(direction!==-1&&direction!==1)||index<0||index>=charts.length||target<0||target>=charts.length)return charts;
 const next=[...charts];
 [next[index],next[target]]=[next[target],next[index]];
 return next;
}
