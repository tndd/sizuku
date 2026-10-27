import {sitesArchiveSchema, mergeSitesArchives} from './sites-archive.ts';
import { localTodayKey } from './demo.ts';
import { z } from 'zod';
import { catalogSchema, defaultCatalog, mergeCatalog, type Catalog } from './tags.ts';
import { automaticDayScore } from './calendar-scoring.ts';
import { assertRecordAtNotFuture } from './record-time.ts';
import { todayKey, shiftDay } from './journal.ts';
export {todayKey,shiftDay};
export const ratingLabels=['最悪','低め','ふつう','良い','最高'];
export const initialTags=['日常','散歩','読書','休憩','仕事','食事','睡眠','服薬'];
export const RecordSchema=z.object({id:z.string().uuid(),at:z.string().datetime({offset:true}),rating:z.number().int().min(1).max(5),ratingExplicit:z.boolean(),note:z.string().max(4000),tags:z.array(z.string().min(1).max(30)).max(20),quantities:z.record(z.string().min(1).max(30),z.number().finite().positive().max(1000000)).optional()}).strict().refine(r=>Object.keys(r.quantities??{}).every(tag=>r.tags.includes(tag)),'数量は選択したタグにだけ設定できます');
export type RecordItem=z.infer<typeof RecordSchema>;
// 旧データの ratingExplicit=false は保存形式の互換フラグ。画面上の評価は常に3（ふつう）。
export const recordRating=(record:Pick<RecordItem,'rating'|'ratingExplicit'>)=>record.ratingExplicit?record.rating:3;
export const ArchiveSchema=z.object({format:z.literal('sizuku-v1'),records:z.array(RecordSchema).max(100000),tags:z.array(z.string().min(1).max(30)).max(1000),catalog:catalogSchema.optional(),sitesArchives:z.array(sitesArchiveSchema).max(20).optional()}).strict();
export type Archive=z.infer<typeof ArchiveSchema>;
export function validateArchive(value:unknown):Archive{const a=ArchiveSchema.parse(value);if(new TextEncoder().encode(JSON.stringify(a,null,2)).byteLength>16*1024*1024)throw Error('保存領域の上限16MBを超えます。元の記録は保持しました。');return a;}
export const emptyArchive=():Archive=>({format:'sizuku-v1',records:[],tags:[...initialTags]});
export const dateOf=(record:RecordItem)=>todayKey(new Date(record.at));
export const localDateOf=(record:RecordItem)=>localTodayKey(new Date(record.at));
export function dayRecords(records:RecordItem[],date:string,local=false){return records.filter(r=>(local?localDateOf(r):dateOf(r))===date).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));}
export function distribution(records:RecordItem[]){const bins=[1,2,3,4,5].map(s=>records.filter(r=>recordRating(r)===s).length),n=records.length;return {bins,n,shares:bins.map(v=>n?v/n:0),above:n?(bins[3]+bins[4]+bins[2]/2)/n:0,below:n?(bins[0]+bins[1]+bins[2]/2)/n:0};}
export function dailyRating(records:RecordItem[],date:string,now=new Date(),local=false){const rows=dayRecords(records,date,local);if(!rows.length)return null;return automaticDayScore(date,rows.map(r=>({id:r.id,date,recordedAt:r.at,score:recordRating(r)})),now,6,1,local).rounded;}
export function sortedTags(tags:string[],records:RecordItem[]){const count=(tag:string)=>records.filter(r=>r.tags.includes(tag)).length;return [...tags].sort((a,b)=>count(b)-count(a)||a.localeCompare(b,'ja'));}
export function catalogFor(archive:Archive):Catalog {
 const base=archive.catalog??{...defaultCatalog(),tags:defaultCatalog().tags.filter(t=>archive.tags.includes(t.name))};
 return catalogSchema.parse(mergeCatalog(base,[...archive.tags,...archive.records.flatMap(r=>r.tags)]));
}
export function tagValue(records:Pick<RecordItem,'tags'|'quantities'>[],tag:string,metric:'entries'|'quantity'='entries'):number {
 const quantity=(r:Pick<RecordItem,'tags'|'quantities'>,name:string)=>r.quantities&&Object.hasOwn(r.quantities,name)?r.quantities[name]:1;
 if(!tag)return metric==='entries'?records.length:records.reduce((sum,r)=>sum+[...new Set(r.tags)].reduce((n,name)=>n+quantity(r,name),0),0);
 return records.reduce((sum,r)=>sum+(r.tags.includes(tag)?metric==='entries'?1:quantity(r,tag):0),0);
}
function stable(value:unknown):string {
 if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+stable(v)).join(',')+'}';
 return JSON.stringify(value);
}
function mergeArchiveCatalog(a:Catalog,b:Catalog):Catalog {
 if(stable(a)===stable(b))return a;
 const conflict=()=>{throw Error('タグ設定に異なる定義があります。元データを保持して中止しました。');};
 const shared=a.groups.filter(g=>b.groups.includes(g));
 if(stable(shared)!==stable(b.groups.filter(g=>a.groups.includes(g))))conflict();
 const tags=new Map(a.tags.map(t=>[t.name,t]));
 for(const t of b.tags){const prior=tags.get(t.name);if(prior&&stable(prior)!==stable(t))conflict();tags.set(t.name,t);}
 const deletedNames=[...new Set([...(a.deletedNames??[]),...(b.deletedNames??[])])];
 if(deletedNames.some(n=>tags.has(n)))conflict();
 const styles={...a.groupStyles};for(const [g,v]of Object.entries(b.groupStyles??{})){if(Object.hasOwn(styles,g)&&stable(styles[g])!==stable(v))conflict();Object.defineProperty(styles,g,{value:v,enumerable:true,writable:true,configurable:true});}
 const result=catalogSchema.parse({revision:Math.max(a.revision,b.revision)+1,groups:[...new Set([...a.groups,...b.groups])],tags:[...tags.values()],...(Object.keys(styles).length?{groupStyles:styles}:{}),...(deletedNames.length?{deletedNames}: {})});
 const withoutRevision=({revision,...rest}:Catalog)=>rest;
 return stable(withoutRevision(result))===stable(withoutRevision(a))?a:result;
}
export function mergeArchive(current:Archive,incoming:unknown):Archive{
 const fromSites=typeof incoming==='object'&&incoming!==null&&'format' in incoming&&incoming.format==='shizuku-local-v1';
 const source=fromSites?sitesArchiveSchema.parse(incoming):null;
 const parsed=source?validateArchive({format:'sizuku-v1',records:source.entries.map(e=>({id:e.id,at:e.recordedAt,rating:e.score??3,ratingExplicit:e.score!==null,note:e.note,tags:e.tags,...(e.quantities?{quantities:e.quantities}:{})})).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.id.localeCompare(b.id)),tags:[...new Set([...source.catalog.tags.map(t=>t.name),...source.entries.flatMap(e=>e.tags)])],catalog:source.catalog,sitesArchives:[source]}):validateArchive(incoming);
 // Replace only the untouched starter catalog, including after its first sync.
 const {revision:_revision,...currentCatalog}=catalogFor(current),{revision:_defaultRevision,...starterCatalog}=defaultCatalog();
 if(source&&!current.records.length&&!current.sitesArchives?.length&&stable(currentCatalog)===stable(starterCatalog)&&stable([...current.tags].sort())===stable([...initialTags].sort()))return parsed;
 const map=new Map(current.records.map(r=>[r.id,r]));
 for(const r of parsed.records){const prior=map.get(r.id);if(prior&&stable(prior)!==stable(r))throw Error('同じIDの異なる記録があります。元データを保持して中止しました。');map.set(r.id,r);}
 const sitesArchives=mergeSitesArchives(current.sitesArchives,parsed.sitesArchives);
 const catalog=current.catalog&&parsed.catalog?mergeArchiveCatalog(current.catalog,parsed.catalog):current.catalog??parsed.catalog;
 return validateArchive({format:'sizuku-v1',records:[...map.values()].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)),tags:[...new Set([...current.tags,...parsed.tags,...parsed.records.flatMap(r=>r.tags),...(catalog?.tags.map(t=>t.name)??[])])],...(catalog?{catalog}: {}),...(sitesArchives.length?{sitesArchives}:{})});
}
export function replaceCatalog(current:Archive,input:Catalog,rename?:{from:string;to:string}):Archive {
 const previous=catalogFor(current),catalog=catalogSchema.parse(input);
 if(catalog.revision!==previous.revision)throw Error('タグ設定が別の操作で更新されています。読み直してから再試行してください。');
 if(previous.tags.some(t=>!catalog.tags.some(next=>next.name===(rename?.from===t.name?rename.to:t.name))))throw Error('タグ定義を消さずにアーカイブしてください。元の記録を保持しました。');
 let records=current.records,tags=current.tags;
 if(rename&&rename.from!==rename.to){
  const {from,to}=rename;
  if(!previous.tags.some(t=>t.name===from)||!catalog.tags.some(t=>t.name===to)||catalog.tags.some(t=>t.name===from))throw Error('名前を変更するタグ定義を確認してください。');
  if(previous.tags.some(t=>t.name===to)||current.tags.includes(to)||records.some(r=>r.tags.includes(to)||Object.hasOwn(r.quantities??{},to)))throw Error('変更先のタグ名は使われています。元の記録を保持しました。');
  records=records.map(r=>({...r,tags:r.tags.map(t=>t===from?to:t),...(r.quantities?{quantities:Object.fromEntries(Object.entries(r.quantities).map(([k,v])=>[k===from?to:k,v]))}: {})}));
  tags=tags.map(t=>t===from?to:t);
 }
 return validateArchive({...current,records,tags:[...new Set([...tags,...catalog.tags.map(t=>t.name)])],catalog:{...catalog,revision:previous.revision+1}});
}
export function dayTitle(records:RecordItem[],date:string,local=false){const rows=dayRecords(records,date,local),comment=rows.find(r=>r.note.trim())?.note.trim();if(comment)return comment;const tags=sortedTags([...new Set(rows.flatMap(r=>r.tags))],rows);return tags.length?`${date} · ${tags.slice(0,2).join('・')}${tags.length>2?' ほか':''}`:date;}
export { demoArchive } from './demo.ts';

export function replaceRecord(current:Archive,original:RecordItem,input:RecordItem):Archive {
 const next=RecordSchema.parse(input),previous=current.records.find(r=>r.id===original.id);
 if(!previous||stable(previous)!==stable(original))throw Error('この記録は別の操作で更新されています。編集内容を控えて閉じ、記録を読み直してください。');
 if(next.id!==original.id)throw Error('記録のIDは変更できません。');
 // 日時は編集で変更できる。日付は at から導出されるため、追随は自動。
 if(next.at!==original.at)assertRecordAtNotFuture(next.at);
 return validateArchive({...current,records:current.records.map(r=>r.id===next.id?next:r),tags:[...new Set([...current.tags,...next.tags])]});
}


/** Native archives use record absence for deletion in the existing three-way sync. */
export function removeRecord(current:Archive,original:RecordItem):Archive {
 const previous=current.records.find(r=>r.id===original.id);
 if(!previous||stable(previous)!==stable(original))throw Error('この記録は別の操作で更新されています。編集内容を控えて閉じ、記録を読み直してください。');
 return validateArchive({...current,records:current.records.filter(r=>r.id!==original.id)});
}
