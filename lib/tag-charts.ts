import {tagValue, type RecordItem} from './model.ts';
import {TAG_ACCENT_COLORS, type Catalog, type TagAccentColor} from './tags.ts';
export const TAG_CHART_COLORS = ['#78a99a','#8da7cb','#b49ac3','#d0a174','#b59c6b','#bf8f99'] as const;
export type TagChart = {tag:string; metric:'quantity'};
/** The legacy automatic color for a tag name: a deterministic hash pick
 * from TAG_CHART_COLORS. This list predates the unified palette and is
 * kept only as the intermediate step of the automatic assignment — the
 * color a tag was historically given by its name — so existing tags
 * keep their color lineage. It is never painted directly anymore:
 * tagChartColorForTag maps it onto the unified palette (see
 * nearestTagAccentColor below). */
function legacyTagChartColorForTag(tag:string):string {
 let hash=0;for(const character of tag)hash=(Math.imul(hash,31)+character.codePointAt(0)!)>>>0;
 return TAG_CHART_COLORS[hash%TAG_CHART_COLORS.length];
}
type Lab={l:number;a:number;b:number};
function hexToLab(hex:string):Lab {
 const channel=(i:number)=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};
 const r=channel(1),g=channel(3),b=channel(5);
 const f=(t:number)=>t>0.008856?t**(1/3):7.787*t+16/116;
 const x=f((0.4124*r+0.3576*g+0.1805*b)/0.95047),y=f(0.2126*r+0.7152*g+0.0722*b),z=f((0.0193*r+0.1192*g+0.9505*b)/1.08883);
 return {l:116*y-16,a:500*(x-y),b:200*(y-z)};
}
/** CIEDE2000 color difference between two CIE Lab colors. */
function deltaE2000(p:Lab,q:Lab):number {
 const c1=Math.hypot(p.a,p.b),c2=Math.hypot(q.a,q.b),cBar=(c1+c2)/2;
 const g=0.5*(1-Math.sqrt(cBar**7/(cBar**7+25**7)));
 const a1=(1+g)*p.a,a2=(1+g)*q.a;
 const cp1=Math.hypot(a1,p.b),cp2=Math.hypot(a2,q.b);
 const hue=(a:number,b:number)=>{if(a===0&&b===0)return 0;const h=Math.atan2(b,a)*180/Math.PI;return h<0?h+360:h;};
 const hp1=hue(a1,p.b),hp2=hue(a2,q.b);
 const dLp=q.l-p.l,dCp=cp2-cp1;
 let dHp2=hp2-hp1;
 if(cp1*cp2===0)dHp2=0;else if(dHp2>180)dHp2-=360;else if(dHp2<-180)dHp2+=360;
 const dHp=2*Math.sqrt(cp1*cp2)*Math.sin(dHp2*Math.PI/360);
 const lBar=(p.l+q.l)/2,cBarP=(cp1+cp2)/2;
 let hBar=hp1+hp2;
 if(cp1*cp2!==0){if(Math.abs(hp1-hp2)<=180)hBar=(hp1+hp2)/2;else if(hp1+hp2<360)hBar=(hp1+hp2+360)/2;else hBar=(hp1+hp2-360)/2;}
 const t=1-0.17*Math.cos((hBar-30)*Math.PI/180)+0.24*Math.cos(2*hBar*Math.PI/180)+0.32*Math.cos((3*hBar+6)*Math.PI/180)-0.20*Math.cos((4*hBar-63)*Math.PI/180);
 const dTheta=30*Math.exp(-(((hBar-275)/25)**2));
 const rc=2*Math.sqrt(cBarP**7/(cBarP**7+25**7));
 const sl=1+(0.015*(lBar-50)**2)/Math.sqrt(20+(lBar-50)**2);
 const sc=1+0.045*cBarP,sh=1+0.015*cBarP*t;
 const rt=-Math.sin(2*dTheta*Math.PI/180)*rc;
 const dl=dLp/sl,dc=dCp/sc,dh=dHp/sh;
 return Math.sqrt(dl*dl+dc*dc+dh*dh+rt*dc*dh);
}
const UNIFIED_PALETTE_LABS=TAG_ACCENT_COLORS.map(c=>({id:c.id,lab:hexToLab(c.id)}));
/** The unified-palette color nearest to the given color, by CIEDE2000
 * (ΔE00 in CIE Lab). A palette color itself is its own nearest color
 * (distance zero), so current colors pass through unchanged; anything
 * outside the palette — the legacy automatic colors and colors saved
 * under the previous palette — resolves to the palette color closest
 * to it. This is a resolution-time rule only: stored data is never
 * rewritten. The legacy mapping it produces:
 * #78a99a→#2e9e77, #8da7cb→#63aed6, #b49ac3→#de5f92, #d0a174→#dd7f24,
 * #b59c6b→#e0a80c, #bf8f99→#de5f92, #87908b→#7d8a83, #b5b5b5→#7d8a83. */
export function nearestTagAccentColor(hex:string):TagAccentColor {
 const target=hexToLab(hex);
 let best=UNIFIED_PALETTE_LABS[0],bestDistance=Infinity;
 for(const candidate of UNIFIED_PALETTE_LABS){const distance=deltaE2000(target,candidate.lab);if(distance<bestDistance){bestDistance=distance;best=candidate;}}
 return best.id;
}
/** The automatic color for a tag name: the legacy hash pick above,
 * mapped onto the unified palette by nearest color. This is the single
 * source of truth for name-based tag colors — calendar tag charts and
 * record tag accents both resolve through here, so the same tag always
 * carries the same color in both places. */
export function tagChartColorForTag(tag:string):string {
 return nearestTagAccentColor(legacyTagChartColorForTag(tag));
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
/** The color a tag carries before palette resolution: the saved color
 * when one is picked, otherwise the legacy automatic color. */
function rawTagColorForTag(catalog:Catalog|undefined,tag:string):string {
 return catalog?.tags.find(t=>t.name===tag)?.color ?? legacyTagChartColorForTag(tag);
}
/** The accent tag marks actually paint with (tail cap, underline, dot
 * fill): the tag's effective color (see tagColorForTag), with extreme
 * values neutralized at drawing time. Neutralization judges the
 * unresolved color, so a (nearly) black or white accent still draws in
 * the neutral gray instead of snapping to the darkest or lightest
 * palette color; mid-tone accents resolve to their nearest palette
 * color exactly as tagColorForTag does. */
export function tagAccentTone(catalog:Catalog|undefined,tag:string):string {
 const raw=rawTagColorForTag(catalog,tag);
 return neutralizeAccent(raw)===NEUTRALIZED_ACCENT?NEUTRALIZED_ACCENT:nearestTagAccentColor(raw);
}
export function tagChartColor(chart:TagChart):string {
 return tagChartColorForTag(chart.tag);
}
/** The effective color for a tag: the color saved on the tag definition in
 * the catalog when the user picked one in the tag editor, otherwise the
 * automatic name-based color above — in both cases mapped onto the
 * unified palette by nearestTagAccentColor, so the effective color is
 * always one of the ten palette colors. A color saved under the previous
 * palette therefore shows as its nearest palette color everywhere,
 * while the stored value itself is left untouched. Record tag accents
 * and calendar tag charts both resolve through here, so a saved color
 * shows up in both places and an unpicked tag keeps the color lineage
 * it has always had. */
export function tagColorForTag(catalog:Catalog|undefined,tag:string):string {
 return nearestTagAccentColor(rawTagColorForTag(catalog,tag));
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
