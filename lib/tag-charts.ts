import {tagValue, type RecordItem} from './model.ts';
export const TAG_CHART_COLORS = ['#78a99a','#8da7cb','#b49ac3','#d0a174','#b59c6b','#bf8f99'] as const;
export const TAG_CHART_HEIGHT = {min:48,max:128,default:64} as const;
export type TagChart = {tag:string; metric:'quantity'; color?:string; height?:number};
/** The automatic color for a tag name: a deterministic hash pick from
 * TAG_CHART_COLORS. This is the single source of truth for name-based tag
 * colors — calendar tag charts and record tag accents both resolve through
 * here, so the same tag always carries the same color in both places. */
export function tagChartColorForTag(tag:string):string {
 let hash=0;for(const character of tag)hash=(Math.imul(hash,31)+character.codePointAt(0)!)>>>0;
 return TAG_CHART_COLORS[hash%TAG_CHART_COLORS.length];
}
export function tagChartColor(chart:TagChart):string {
 if(chart.color && /^#[0-9a-f]{6}$/i.test(chart.color))return chart.color;
 return tagChartColorForTag(chart.tag);
}
export function tagChartHeight(chart:TagChart):number {return Number.isInteger(chart.height)&&chart.height!>=TAG_CHART_HEIGHT.min&&chart.height!<=TAG_CHART_HEIGHT.max?chart.height!:TAG_CHART_HEIGHT.default;}
/** Narrow-column label; exact quantities remain in the accessible day description and tooltip. */
export function compactTagChartValue(value:number):string {
 if(value===0)return '0';
 if(String(value).length<=4)return String(value);
 if(value>=1e15)return value.toExponential(0).replace('e+','e');
 if(value>=1000){for(const [divisor,suffix] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'k']] as const)if(value>=divisor)return Number((value/divisor).toPrecision(2))+suffix;}
 const rounded=Number(value.toPrecision(2));
 return rounded<0.01?rounded.toExponential(0).replace('e+','e'):String(rounded);
}
/** Display preferences only; never part of the journal archive or sync payload. */
export function readTagCharts(raw:string|null):TagChart[] {
 try {
  const value:unknown=JSON.parse(raw??'[]');
  if(!Array.isArray(value))return [];
  const seen=new Set<string>();
  return value.flatMap(item=>{
   if(!item||typeof item.tag!=='string'||!item.tag.trim()||item.tag.length>30||seen.has(item.tag))return [];
   seen.add(item.tag);
   return [{tag:item.tag,metric:'quantity' as const,...(typeof item.color==='string'&&/^#[0-9a-f]{6}$/i.test(item.color)?{color:item.color}:{}),...(Number.isInteger(item.height)&&item.height>=TAG_CHART_HEIGHT.min&&item.height<=TAG_CHART_HEIGHT.max?{height:item.height}:{})}];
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
