import {recordRating,shiftDay} from '../model.ts';
import type {AssociationRecord} from './association.ts';

/**
 * Future impact: for each tag (and each pair of tags recorded together),
 * compare the condition of the day AFTER the tag was recorded against the
 * mean condition of all recorded days. A day's condition is the mean of
 * that day's effective record ratings (recordRating), and each day counts
 * as one unit: the baseline is the mean of the per-day means over all
 * recorded days, and a tag's next-day mean is the mean of the per-day
 * means over its counted next days.
 *
 * This deliberately does NOT use the calendar's automatic day score
 * (Issue #154, plan B): the day score decays back to 3 with a 6h half-life
 * and is rounded to an integer, which compressed real next-day differences
 * of ±0.3 into displayed impacts of about ±0.1 (measured transfer ≈0.32),
 * so the numbers here no longer agree with the calendar's day score.
 * Descriptive only: no imputation for unrecorded days, no causal claim.
 *
 * Sample tiers, counted in days whose next day has records:
 * 10+ days = ranked, 5-9 days = reference (shown dim, not ranked),
 * fewer than 5 days = not computed.
 */
export type FutureImpactTier='ranked'|'reference'|'insufficient';
export interface SingleFutureImpact{tag:string;days:number;nextDayMean:number|null;impact:number|null;tier:FutureImpactTier;weekdayNote:string|null;bandNote:string|null}
export interface ComboFutureImpact{tags:[string,string];days:number;nextDayMean:number|null;impact:number|null;tier:FutureImpactTier}
export interface TagChain{from:string;to:string;baseDays:number;followDays:number;share:number;atNight:boolean}
export interface FutureImpactAnalysis{baseline:number|null;singles:SingleFutureImpact[];combos:ComboFutureImpact[];chains:TagChain[]}

const RANKED_DAYS=10,REFERENCE_DAYS=5,CHAIN_MIN_DAYS=10,CHAIN_LIMIT=5;
const bands:[string,number,number][]=[['深夜',0,6],['朝',6,12],['昼',12,17],['夕方',17,20],['夜',20,24]];
const bandOf=(hour:number)=>bands.find(([,from,to])=>hour>=from&&hour<to)![0];
const tierOf=(days:number):FutureImpactTier=>days>=RANKED_DAYS?'ranked':days>=REFERENCE_DAYS?'reference':'insufficient';
const mean=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;

export function analyzeFutureImpact(records:readonly AssociationRecord[],tags:readonly string[],options:{timeZone:string;local?:boolean;now?:Date}):FutureImpactAnalysis{
 // `local` and `now` were only inputs to the calendar day score and are
 // no longer used; they stay in the signature for caller compatibility.
 const {timeZone}=options;
 const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
 const hourFormat=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',hourCycle:'h23'});
 const dayOf=(at:string)=>{const parts=dayFormat.formatToParts(new Date(at));return ['year','month','day'].map(type=>parts.find(p=>p.type===type)!.value).join('-');};
 const hourOf=(at:string)=>Number(hourFormat.format(new Date(at)));

 // Same validation and de-duplication discipline as describeRecords:
 // conflicting duplicate ids stop the analysis, invalid rows are excluded.
 const seen=new Map<string,string>();const rows:AssociationRecord[]=[];
 for(const record of records){
  const serialized=JSON.stringify([record.at,record.rating,record.ratingExplicit,[...record.tags].sort(),Object.entries(record.quantities??{}).sort()]);
  if(seen.has(record.id)){if(seen.get(record.id)!==serialized)throw Error('同じIDの異なる記録があります。');continue;}
  seen.set(record.id,serialized);
  const datePart=/^(\d{4})-(\d{2})-(\d{2})T/.exec(record.at);
  const calendarValid=!!datePart&&Number.isFinite(Date.parse(record.at.slice(0,10)+'T00:00:00Z'))&&new Date(record.at.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)===record.at.slice(0,10);
  if(!calendarValid||!Number.isFinite(Date.parse(record.at))||!/(Z|[+-]\d\d:\d\d)$/.test(record.at)||!Number.isInteger(record.rating)||record.rating<1||record.rating>5)continue;
  rows.push(record);
 }

 const byDay=new Map<string,AssociationRecord[]>();
 for(const record of rows){const day=dayOf(record.at);const list=byDay.get(day);if(list)list.push(record);else byDay.set(day,[record]);}
 const dayMeans=new Map<string,number>();
 for(const [day,dayRows] of byDay){
  const dayMean=mean(dayRows.map(r=>recordRating(r)));
  if(dayMean!==null)dayMeans.set(day,dayMean);
 }
 const baseline=mean([...dayMeans.values()]);

 const summarize=(days:Set<string>)=>{
  const counted=[...days].filter(day=>dayMeans.has(shiftDay(day,1)));
  const nextDayMean=mean(counted.map(day=>dayMeans.get(shiftDay(day,1))!));
  return {days:counted.length,nextDayMean,impact:nextDayMean!==null&&baseline!==null?nextDayMean-baseline:null,tier:tierOf(counted.length),counted};
 };
 const byTier=(a:{tier:FutureImpactTier;impact:number|null;days:number},b:{tier:FutureImpactTier;impact:number|null;days:number})=>{
  const rank=(t:FutureImpactTier)=>t==='ranked'?0:t==='reference'?1:2;
  return rank(a.tier)-rank(b.tier)||(b.impact??-Infinity)-(a.impact??-Infinity)||b.days-a.days;
 };

 const tagNames=[...new Set([...tags,...rows.flatMap(r=>r.tags)])];
 const tagDays=new Map<string,Set<string>>();
 for(const tag of tagNames)tagDays.set(tag,new Set());
 for(const [day,dayRows] of byDay)for(const tag of new Set(dayRows.flatMap(r=>r.tags)))tagDays.get(tag)?.add(day);

 const singles:SingleFutureImpact[]=tagNames.map(tag=>{
  const {days,nextDayMean,impact,tier,counted}=summarize(tagDays.get(tag)!);
  let weekdayNote:string|null=null,bandNote:string|null=null;
  if(tier==='ranked'){
   const weekdayCounts=new Map<string,number>();
   for(const day of counted){const name=new Intl.DateTimeFormat('ja-JP',{timeZone:'UTC',weekday:'short'}).format(new Date(day+'T00:00:00Z'));weekdayCounts.set(name,(weekdayCounts.get(name)??0)+1);}
   const [topWeekday,topCount]=[...weekdayCounts].sort((a,b)=>b[1]-a[1])[0];
   if(topCount*3>=counted.length)weekdayNote=`対象の日は${topWeekday}曜に集中しています（${counted.length}日中${topCount}日）。`;
   const bandCounts=new Map<string,number>();
   for(const day of counted){const dayBands=new Set(byDay.get(day)!.filter(r=>r.tags.includes(tag)).map(r=>bandOf(hourOf(r.at))));for(const band of dayBands)bandCounts.set(band,(bandCounts.get(band)??0)+1);}
   const [topBand,bandCount]=[...bandCounts].sort((a,b)=>b[1]-a[1])[0];
   if(bandCount*2>=counted.length)bandNote=`${topBand}に多い`;
  }
  return {tag,days,nextDayMean,impact,tier,weekdayNote,bandNote};
 }).sort((a,b)=>byTier(a,b)||a.tag.localeCompare(b.tag,'ja'));

 // Combos: only pairs of tags attached to the same record, aggregated by day.
 const pairDays=new Map<string,{tags:[string,string];days:Set<string>}>();
 for(const [day,dayRows] of byDay)for(const record of dayRows){
  const unique=[...new Set(record.tags)].sort((a,b)=>a.localeCompare(b,'ja'));
  for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++){
   const key=unique[i]+'\u0000'+unique[j];
   const entry=pairDays.get(key)??{tags:[unique[i],unique[j]] as [string,string],days:new Set<string>()};
   entry.days.add(day);pairDays.set(key,entry);
  }
 }
 const combos:ComboFutureImpact[]=[...pairDays.values()].map(({tags:pair,days:daysSet})=>{
  const {days,nextDayMean,impact,tier}=summarize(daysSet);
  return {tags:pair,days,nextDayMean,impact,tier};
 }).sort((a,b)=>byTier(a,b)||a.tags.join('').localeCompare(b.tags.join(''),'ja'));

 // Chains: ordered pairs where a record of `to` follows a record of `from`
 // later the same day. Share is over the days `from` was recorded.
 const chains:TagChain[]=[];
 for(const from of tagNames)for(const to of tagNames){
  if(from===to)continue;
  const base=[...tagDays.get(from)!];
  if(base.length<CHAIN_MIN_DAYS)continue;
  let followDays=0,nightDays=0;
  for(const day of base){
   const dayRows=byDay.get(day)!;
   const fromTimes=dayRows.filter(r=>r.tags.includes(from)).map(r=>Date.parse(r.at));
   const following=dayRows.filter(r=>r.tags.includes(to)&&fromTimes.some(t=>Date.parse(r.at)>t)).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
   if(!following.length)continue;
   followDays++;
   const hour=hourOf(following[0].at);
   if(hour>=20||hour<5)nightDays++;
  }
  if(!followDays)continue;
  chains.push({from,to,baseDays:base.length,followDays,share:followDays/base.length,atNight:nightDays*2>=followDays});
 }
 chains.sort((a,b)=>b.share-a.share||b.followDays-a.followDays||a.from.localeCompare(b.from,'ja')||a.to.localeCompare(b.to,'ja'));

 return {baseline,singles,combos,chains:chains.slice(0,CHAIN_LIMIT)};
}
