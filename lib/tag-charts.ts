import {tagValue, type RecordItem} from './model.ts';
import type {Catalog} from './tags.ts';
export const TAG_CHART_COLORS = ['#78a99a','#8da7cb','#b49ac3','#d0a174','#b59c6b','#bf8f99'] as const;
export type TagChart = {tag:string; metric:'quantity'};
/** The automatic color for a tag name: a deterministic hash pick from
 * TAG_CHART_COLORS. This is the single source of truth for name-based tag
 * colors — calendar tag charts and record tag accents both resolve through
 * here, so the same tag always carries the same color in both places. */
export function tagChartColorForTag(tag:string):string {
 let hash=0;for(const character of tag)hash=(Math.imul(hash,31)+character.codePointAt(0)!)>>>0;
 return TAG_CHART_COLORS[hash%TAG_CHART_COLORS.length];
}
/** The light gray an extreme accent is drawn in instead: the app's own
 * neutral gray (the rating scale's middle gray), which reads as a pale
 * gray on both the light and the dark theme. */
export const NEUTRALIZED_ACCENT = '#c0c0c0';
function relativeLuminance(hex:string):number {
 const channel=(i:number)=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;};
 return 0.2126*channel(1)+0.7152*channel(3)+0.0722*channel(5);
}
/** An accent that is (nearly) black or (nearly) white floats off the
 * surface in every tag display, so at drawing time it is pulled to a
 * light neutral gray. Mid-tone accents pass through untouched. This is
 * a drawing rule only: the stored color and the chart color never
 * change, so a tag keeps one color identity everywhere. */
export function neutralizeAccent(hex:string):string {
 const luminance=relativeLuminance(hex);
 return luminance<=0.05||luminance>=0.90?NEUTRALIZED_ACCENT:hex;
}
/** The accent tag marks actually paint with (tail cap, underline, dot
 * fill): the tag's effective color — the saved color when one is picked,
 * otherwise the automatic color (see tagColorForTag) — with extreme
 * values neutralized at drawing time. */
export function tagAccentTone(catalog:Catalog|undefined,tag:string):string {
 return neutralizeAccent(tagColorForTag(catalog,tag));
}
export function tagChartColor(chart:TagChart):string {
 return tagChartColorForTag(chart.tag);
}
/** The effective color for a tag: the color saved on the tag definition in
 * the catalog when the user picked one in the tag editor, otherwise the
 * automatic name-based color above. Record tag accents and calendar tag
 * charts both resolve through here, so a saved color shows up in both
 * places and an unpicked tag keeps the color it has always had. */
export function tagColorForTag(catalog:Catalog|undefined,tag:string):string {
 return catalog?.tags.find(t=>t.name===tag)?.color ?? tagChartColorForTag(tag);
}
/** Narrow-column label; quantities display as integers (see formatTagChartValue). */
export function compactTagChartValue(value:number):string {
 const rounded=Math.round(value);
 if(rounded===0)return '0';
 if(String(rounded).length<=4)return String(rounded);
 if(rounded>=1e15)return rounded.toExponential(0).replace('e+','e');
 for(const [divisor,suffix] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'k']] as const)if(rounded>=divisor)return Number((rounded/divisor).toPrecision(2))+suffix;
 return String(rounded);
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

/** Quantities are whole numbers in this product, so every displayed total
 * is an integer. Legacy fractional totals are rounded here, at display time
 * only; stored data is never rewritten, and float noise (0.30000000000000004)
 * can never leak into a label. */
export function formatTagChartValue(value:number):string {
 return new Intl.NumberFormat('ja-JP',{maximumFractionDigits:0}).format(value);
}

/** Reorder only browser display preferences, retaining each card's settings. */
export function moveTagChart(charts:TagChart[],index:number,direction:-1|1):TagChart[]{
 const target=index+direction;
 if(!Number.isInteger(index)||(direction!==-1&&direction!==1)||index<0||index>=charts.length||target<0||target>=charts.length)return charts;
 const next=[...charts];
 [next[index],next[target]]=[next[target],next[index]];
 return next;
}
