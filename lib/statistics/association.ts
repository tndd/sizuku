/**
 * Exploratory association of TAG RECORDING with ratings, not treatment effects.
 * The archive does not establish event time, true non-exposure or indications.
 * A missing tag means only "not recorded". No p-values, causal claims or Elo.
 * One row per calendar day; exact prior-day lower median, weekday and calendar
 * quarter strata. Equal-weight overlapping strata use min(n1,n0) weights.
 * Fixed 14-calendar-day cluster bootstrap re-fits those strata each draw.
 * Its pointwise percentile range is approximate, not simultaneous coverage.
 */
// ratingExplicit は既存アーカイブとの互換性のためだけに残す。
export interface AssociationRecord {
  id: string; at: string; rating: number; ratingExplicit: boolean; tags: string[];
  quantities?: Record<string, number>;
}
export interface AssociationOptions {
  timeZone: string;
  dataRevision?: string;
  stateResponsiveTags?: string[];
  bootstrapSamples?: number;
  seed?: number;
  /** Trailing calendar days, ending at the last recorded day, whose daily
   * outcomes define the reference spread for the standardized estimate.
   * Undefined keeps every recorded day in the reference. */
  referenceWindowDays?: number;
}
export interface AssociationResult {
  tag: string;
  status: 'not_estimable' | 'uncertain' | 'exploratory';
  reasonCodes: string[];
  estimatePp: number | null;
  intervalPp: [number, number] | null;
  /** estimatePp divided by the reference spread of daily outcomes
   * (diagnostics.outcomeSdPp), in standard-deviation units. A display
   * transform of the same estimate, not a separate model or a ranking. */
  estimateSd: number | null;
  intervalSd: [number, number] | null;
  rankBand: null;
  diagnostics: {
    tagDays: number; comparisonDays: number; matchedTagDays: number;
    matchedComparisonDays: number; effectiveDays: number; missingRatingDays: number;
    missingBaselineDays: number; coverage: number; blocks: number;
    recordedDays: number; calendarDays: number; missingCalendarDays: number;
    ratedRecords: number; invalidRatings: number; duplicateRecords: number;
    invalidRecords: number; overlapStrata: number; bootstrapSuccessful: number;
    firstHalfEstimatePp: number | null; secondHalfEstimatePp: number | null;
    ordinalCounts: number[]; observedTagPp: number | null; observedComparisonPp: number | null;
    outcomeSdPp: number | null; referenceWindowDays: number | null; referenceOutcomeDays: number;
  };
  modelVersion: string;
  dataRevision: string;
  targetWindow: 'same_calendar_day';
  comparisonPopulationId: string | null;
}
interface Day { key: string; epoch: number; tags: Set<string>; ratings: number[]; outcome: number | null; baseline: number | null; stratum: string }
const DAY = 86_400_000;
const VERSION = 'recorded-day-matched-v2-default-neutral';
const MAX_CALENDAR_DAYS = 3660;
function validCalendarDate(at: string): boolean {
  const m=/^(\d{4})-(\d{2})-(\d{2})T/.exec(at);
  if(!m)return false;
  const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
  const leap=year%4===0&&(year%100!==0||year%400===0);
  const lengths=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  return month>=1&&month<=12&&day>=1&&day<=lengths[month-1];
}
const median = (values: number[]) => [...values].sort((a,b)=>a-b)[Math.floor((values.length-1)/2)];
function hash(value: string): string { let n=2166136261;for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);return (n>>>0).toString(16); }
function rng(seed: number) { let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296); }
function fit(days: Day[], tag: string) {
  const strata = new Map<string, {yes: Day[];no: Day[]}>();
  for (const day of days) {
    if(day.baseline===null||day.outcome===null)continue;
    const group=strata.get(day.stratum)??{yes:[],no:[]};
    (day.tags.has(tag)?group.yes:group.no).push(day);strata.set(day.stratum,group);
  }
  let sum=0,weight=0,n1=0,n0=0;const matched: Day[]=[];const keys: string[]=[];
  for(const [key,{yes,no}] of strata) {
    if(!yes.length||!no.length)continue;
    const w=Math.min(yes.length,no.length);
    const average=(rows:Day[])=>rows.reduce((s,d)=>s+d.outcome!,0)/rows.length;
    sum+=w*(average(yes)-average(no));weight+=w;n1+=yes.length;n0+=no.length;
    matched.push(...yes,...no);keys.push(key);
  }
  return {estimate:weight?100*sum/weight:null,weight,n1,n0,matched,keys:keys.sort()};
}
/** No Date.now(), device-zone inference, storage or network side effects. */
export function analyzeTagAssociations(records: readonly AssociationRecord[], tags: readonly string[], options: AssociationOptions): AssociationResult[] {
  if (options.bootstrapSamples !== undefined && (!Number.isFinite(options.bootstrapSamples) || options.bootstrapSamples < 1)) throw Error('bootstrapSamples must be finite and positive');
  if (options.seed !== undefined && !Number.isFinite(options.seed)) throw Error('seed must be finite');
  if (options.referenceWindowDays !== undefined && (!Number.isInteger(options.referenceWindowDays) || options.referenceWindowDays < 1)) throw Error('referenceWindowDays must be a positive integer');
  // Invalid timezone is an explicit caller error, never silently converted to JST.
  const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:options.timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
  const dateKey=(at:number)=>{const p=formatter.formatToParts(at);const get=(type:string)=>p.find(v=>v.type===type)!.value;return `${get('year')}-${get('month')}-${get('day')}`;};
  let duplicates=0,invalid=0,rated=0,invalidRatings=0;
  const seen=new Map<string,string>();const grouped=new Map<string,Day>();const canonical:string[]=[];
  for(const r of records) {
    const serial=JSON.stringify([r.at,r.rating,r.ratingExplicit,[...r.tags].sort()]);
    if(seen.has(r.id)){if(seen.get(r.id)!==serial)throw Error('Conflicting records share an ID');duplicates++;continue;}
    seen.set(r.id,serial);
    const at=Date.parse(r.at);
    if(!Number.isFinite(at)||!validCalendarDate(r.at)||!/(Z|[+-]\d\d:\d\d)$/.test(r.at)){invalid++;continue;}
    const score=r.ratingExplicit?r.rating:3;
    canonical.push(`${r.id}:${serial}`);
    const key=dateKey(at),epoch=Date.parse(key+'T00:00:00Z')/DAY;
    const d=grouped.get(key)??{key,epoch,tags:new Set<string>(),ratings:[],outcome:null,baseline:null,stratum:''};
    for(const tag of r.tags)d.tags.add(tag);
    if(Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5){d.ratings.push(score);rated++;}
    else invalidRatings++;
    grouped.set(key,d);
  }
  const days=[...grouped.values()].sort((a,b)=>a.epoch-b.epoch);
  const byEpoch=new Map(days.map(d=>[d.epoch,d]));
  for(const d of days) {
    const prior=byEpoch.get(d.epoch-1);
    d.outcome=d.ratings.length?d.ratings.filter(r=>r>=4).length/d.ratings.length:null;
    d.baseline=prior?.ratings.length?median(prior.ratings):null;
    const [year,month]=d.key.split('-');
    d.stratum=`${d.baseline}|${new Date(d.epoch*DAY).getUTCDay()}|${year}Q${Math.floor((Number(month)-1)/3)}`;
  }
  // Reference spread for the standardized estimate: population SD of the
  // daily outcomes (share of ratings >= 4, in points) over the trailing
  // reference window ending at the last recorded day. Needs at least two
  // outcome days and a non-zero spread, otherwise standardization is null.
  const windowDays=options.referenceWindowDays??null;
  const lastEpoch=days.length?days.at(-1)!.epoch:0;
  const referenceOutcomes=days.filter(d=>d.outcome!==null&&(windowDays===null||d.epoch>lastEpoch-windowDays)).map(d=>100*d.outcome!);
  const outcomeSdPp=(()=>{if(referenceOutcomes.length<2)return null;const m=referenceOutcomes.reduce((a,b)=>a+b,0)/referenceOutcomes.length;const sd=Math.sqrt(referenceOutcomes.reduce((a,b)=>a+(b-m)**2,0)/referenceOutcomes.length);return sd>1e-12?sd:null;})();
  const revision=options.dataRevision??hash(canonical.sort().join('\n')+'|'+options.timeZone);
  const stateResponsive=new Set(['服薬',...(options.stateResponsiveTags??[])]);
  const allTags=[...new Set(tags)];
  const calendarDays=days.length?days.at(-1)!.epoch-days[0].epoch+1:0;
  const samples=Math.max(200,Math.min(2000,Math.floor(options.bootstrapSamples??400)));
  const ordinalCounts=[1,2,3,4,5].map(r=>days.reduce((n,d)=>n+d.ratings.filter(v=>v===r).length,0));
  return allTags.map(tag=>{
    const tagged=days.filter(d=>d.tags.has(tag));
    const observed=(rows:Day[])=>{const rated=rows.filter(d=>d.outcome!==null);return rated.length?100*rated.reduce((s,d)=>s+d.outcome!,0)/rated.length:null;};
    const eligible=days.filter(d=>d.baseline!==null&&d.outcome!==null);
    const point=fit(eligible,tag);
    const matchedEpochs=new Set(point.matched.map(d=>d.epoch));
    const blockId=(d:Day)=>Math.floor(d.epoch/14);
    const blocks=new Set(point.matched.map(blockId)).size;
    const base:AssociationResult={tag,status:'not_estimable',reasonCodes:[],estimatePp:null,intervalPp:null,estimateSd:null,intervalSd:null,rankBand:null,
      diagnostics:{tagDays:tagged.length,comparisonDays:days.length-tagged.length,matchedTagDays:point.n1,matchedComparisonDays:point.n0,
      effectiveDays:2*point.weight,missingRatingDays:days.filter(d=>d.outcome===null).length,
      missingBaselineDays:days.filter(d=>d.baseline===null).length,coverage:days.length?matchedEpochs.size/days.length:0,blocks,
      recordedDays:days.length,calendarDays,missingCalendarDays:calendarDays-days.length,ratedRecords:rated,invalidRatings,
      duplicateRecords:duplicates,invalidRecords:invalid,overlapStrata:point.keys.length,bootstrapSuccessful:0,
      firstHalfEstimatePp:null,secondHalfEstimatePp:null,ordinalCounts:[...ordinalCounts],observedTagPp:observed(tagged),observedComparisonPp:observed(days.filter(d=>!d.tags.has(tag))),
      outcomeSdPp,referenceWindowDays:windowDays,referenceOutcomeDays:referenceOutcomes.length},
      modelVersion:VERSION,dataRevision:revision,targetWindow:'same_calendar_day',comparisonPopulationId:null};
    const stop=(reason:string)=>{base.reasonCodes.push(reason);return base;};
    if(!days.length)return stop('no_records');
    if(calendarDays>MAX_CALENDAR_DAYS)return stop('calendar_span_too_large');
    if(!tagged.length)return stop('no_tag_records');
    if(stateResponsive.has(tag))return stop('state_responsive_requires_pre_event_and_confirmed_comparator');
    if(tagged.length===days.length)return stop('no_comparable_unrecorded');
    if(allTags.some(other=>other!==tag&&days.every(d=>d.tags.has(tag)===d.tags.has(other))))return stop('inseparable_cotags');
    if(!days.some(d=>d.outcome!==null))return stop('outcome_missing');
    if(!eligible.length)return stop('baseline_unconfirmed');
    if(point.estimate===null)return stop('no_overlap');
    // Conservative display gates, not a theorem that this many days suffice.
    if(point.n1<12||point.n0<12||point.weight<12||blocks<8)return stop('sparse_comparable_days');
    const groups=new Map<number,Day[]>();
    for(const d of eligible){const b=blockId(d);groups.set(b,[...(groups.get(b)??[]),d]);}
    // Include empty calendar blocks so observation gaps stay in resampling support.
    const first=Math.floor(days[0].epoch/14),last=Math.floor(days.at(-1)!.epoch/14);
    const blockList=Array.from({length:last-first+1},(_,i)=>groups.get(first+i)??[]);
    const random=rng((options.seed??20261018)^parseInt(hash(tag),16));const estimates:number[]=[];
    for(let b=0;b<samples;b++) {
      const draw:Day[]=[];for(let i=0;i<blockList.length;i++)draw.push(...blockList[Math.floor(random()*blockList.length)]);
      const v=fit(draw,tag).estimate;if(v!==null)estimates.push(v);
    }
    base.diagnostics.bootstrapSuccessful=estimates.length;
    if(estimates.length<samples*.9)return stop('bootstrap_unstable');
    estimates.sort((a,b)=>a-b);
    const quantile=(p:number)=>{const i=(estimates.length-1)*p,l=Math.floor(i);return estimates[l]+(estimates[Math.ceil(i)]-estimates[l])*(i-l);};
    const lo=Math.min(point.estimate,quantile(.025)),hi=Math.max(point.estimate,quantile(.975));
    base.estimatePp=point.estimate;base.intervalPp=[lo,hi];
    if(outcomeSdPp!==null){base.estimateSd=point.estimate/outcomeSdPp;base.intervalSd=[lo/outcomeSdPp,hi/outcomeSdPp];}
    base.comparisonPopulationId=hash(point.matched.map(d=>d.key).sort().join('|'));
    base.reasonCodes=['recording_association_only','absence_is_not_confirmed_nonexposure','within_day_order_unknown','residual_confounding','pointwise_interval_not_rank_interval','carryover_not_resolved','regression_to_mean_not_resolved'];
    const middle=(days[0].epoch+days.at(-1)!.epoch)/2;
    const a=fit(eligible.filter(d=>d.epoch<=middle),tag),b=fit(eligible.filter(d=>d.epoch>middle),tag);
    base.diagnostics.firstHalfEstimatePp=a.estimate;base.diagnostics.secondHalfEstimatePp=b.estimate;
    const unstable=a.weight<6||b.weight<6||a.estimate===null||b.estimate===null||(a.estimate*b.estimate<0&&Math.abs(a.estimate-b.estimate)>20);
    if(unstable)base.reasonCodes.push('unstable_over_time');
    if(base.diagnostics.coverage<.25)base.reasonCodes.push('limited_overlap_coverage');
    if(lo<=0&&hi>=0)base.reasonCodes.push('interval_crosses_zero');
    if(hi-lo<1e-8)base.reasonCodes.push('degenerate_bootstrap_interval');
    base.status=unstable||base.diagnostics.coverage<.25||(lo<=0&&hi>=0)||hi-lo<1e-8?'uncertain':'exploratory';
    return base;
  });
}
