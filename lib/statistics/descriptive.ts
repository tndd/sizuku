import type {AssociationRecord} from './association.ts';
export interface RatingSummary { count:number; mean:number|null; highShare:number|null; bins:number[]; explicitCount:number; explicitMean:number|null }
const summarize=(rows:AssociationRecord[]):RatingSummary=>{
 const ratings=rows.map(r=>r.ratingExplicit?r.rating:3);
 const explicit=rows.filter(r=>r.ratingExplicit).map(r=>r.rating);
 return {count:ratings.length,mean:ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null,
 highShare:ratings.length?ratings.filter(r=>r>=4).length/ratings.length:null,
 bins:[1,2,3,4,5].map(n=>ratings.filter(r=>r===n).length),
 explicitCount:explicit.length,explicitMean:explicit.length?explicit.reduce((a,b)=>a+b,0)/explicit.length:null};
};
export interface DescriptiveOptions { referenceWindowDays?: number }
export interface ReferenceSpread { windowDays:number|null; anchorDay:string|null; recordedDays:number; mean:number|null; sd:number|null }
/** Descriptive records only; no imputation, uncertainty estimate or causal ranking. */
export function describeRecords(records:readonly AssociationRecord[],tags:readonly string[],timeZone:string,options:DescriptiveOptions={}){
 if(options.referenceWindowDays!==undefined&&(!Number.isInteger(options.referenceWindowDays)||options.referenceWindowDays<1))throw Error('referenceWindowDays must be a positive integer');
 const format=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
 const day=(at:string)=>{const parts=format.formatToParts(new Date(at));return ['year','month','day'].map(type=>parts.find(p=>p.type===type)!.value).join('-');};
 const seen=new Map<string,string>();const rows:AssociationRecord[]=[];let invalidRecords=0,duplicates=0;
 for(const record of records){
  const serialized=JSON.stringify([record.at,record.rating,record.ratingExplicit,[...record.tags].sort(),Object.entries(record.quantities??{}).sort()]);
  if(seen.has(record.id)){if(seen.get(record.id)!==serialized)throw Error('同じIDの異なる記録があります。');duplicates++;continue;}
  seen.set(record.id,serialized);
  const datePart=/^(\d{4})-(\d{2})-(\d{2})T/.exec(record.at);
  const calendarValid=!!datePart&&Number.isFinite(Date.parse(record.at.slice(0,10)+'T00:00:00Z'))&&new Date(record.at.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)===record.at.slice(0,10);
  if(!calendarValid||!Number.isFinite(Date.parse(record.at))||!/(Z|[+-]\d\d:\d\d)$/.test(record.at)||!Number.isInteger(record.rating)||record.rating<1||record.rating>5){invalidRecords++;continue;}
  rows.push(record);
 }
 const days=[...new Set(rows.map(r=>day(r.at)))].sort();
 const calendarDays=days.length?(Date.parse(days.at(-1)!+'T00:00:00Z')-Date.parse(days[0]+'T00:00:00Z'))/86400000+1:0;
 // Reference spread for the standardized deviations: the trailing window
 // ending at the last recorded day (or every day when no window is given).
 // Mean and population SD are over record ratings inside the window, with
 // the same neutral-3 reading of legacy rows as the summaries above.
 const anchorDay=days.at(-1)??null;
 const windowDays=options.referenceWindowDays??null;
 const windowStart=anchorDay!==null&&windowDays!==null?new Date(Date.parse(anchorDay+'T00:00:00Z')-(windowDays-1)*86400000).toISOString().slice(0,10):null;
 const inWindow=(r:AssociationRecord)=>windowStart===null||day(r.at)>=windowStart;
 const windowRows=rows.filter(inWindow);
 const windowRatings=windowRows.map(r=>r.ratingExplicit?r.rating:3);
 const referenceMean=windowRatings.length?windowRatings.reduce((a,b)=>a+b,0)/windowRatings.length:null;
 const referenceSd=windowRatings.length>=2&&referenceMean!==null?Math.sqrt(windowRatings.reduce((a,b)=>a+(b-referenceMean)**2,0)/windowRatings.length):null;
 const reference:ReferenceSpread={windowDays,anchorDay,recordedDays:new Set(windowRows.map(r=>day(r.at))).size,mean:referenceMean,sd:referenceSd!==null&&referenceSd>1e-12?referenceSd:null};
 const deviation=(groupRows:AssociationRecord[])=>{
  if(reference.mean===null||reference.sd===null)return null;
  const group=groupRows.filter(inWindow);
  if(!group.length)return null;
  const groupMean=group.reduce((a,r)=>a+(r.ratingExplicit?r.rating:3),0)/group.length;
  return (groupMean-reference.mean)/reference.sd;
 };
 return {overall:summarize(rows),recordedDays:days.length,calendarDays,missingDays:calendarDays-days.length,firstDay:days[0]??null,lastDay:days.at(-1)??null,invalidRecords,duplicates,reference,
 tags:[...new Set([...tags,...rows.flatMap(r=>r.tags)])].map(tag=>{
  const present=rows.filter(r=>r.tags.includes(tag)),absent=rows.filter(r=>!r.tags.includes(tag));
  return {tag,present:summarize(present),absent:summarize(absent),recordedDays:new Set(present.map(r=>day(r.at))).size,
   presentDeviationSd:deviation(present),absentDeviationSd:deviation(absent),
   quantity:present.reduce((sum,r)=>sum+(Object.hasOwn(r.quantities??{},tag)?r.quantities![tag]:1),0)};
 })};
}
