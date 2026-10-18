import { z } from 'zod';
import { automaticDayScore } from './calendar-scoring.ts';
import { todayKey, shiftDay } from './journal.ts';
export {todayKey,shiftDay};
export const palette=['#C88787','#C5A56F','#111111','#9DB7A4','#7EA795'];
export const darkPalette=['#D5A3A3','#D4BE94','#FFFFFF','#A9C4B1','#8FBFB0'];
export const ratingLabels=['とてもつらい','低め','ふつう','まずまず','良い'];
export const initialTags=['日常','散歩','読書','休憩','仕事','食事','睡眠','服薬'];
export const RecordSchema=z.object({id:z.string().uuid(),at:z.string().datetime({offset:true}),rating:z.number().int().min(1).max(5),ratingExplicit:z.boolean(),note:z.string().max(4000),tags:z.array(z.string().min(1).max(30)).max(20)}).strict();
export type RecordItem=z.infer<typeof RecordSchema>;
export const ArchiveSchema=z.object({format:z.literal('sizuku-v1'),records:z.array(RecordSchema).max(100000),tags:z.array(z.string().min(1).max(30)).max(1000)}).strict();
export type Archive=z.infer<typeof ArchiveSchema>;
export function validateArchive(value:unknown):Archive{const a=ArchiveSchema.parse(value);if(new TextEncoder().encode(JSON.stringify(a,null,2)).byteLength>16*1024*1024)throw Error('保存領域の上限16MBを超えます。元の記録は保持しました。');return a;}
export const emptyArchive=():Archive=>({format:'sizuku-v1',records:[],tags:[...initialTags]});
export const dateOf=(record:RecordItem)=>todayKey(new Date(record.at));
export function dayRecords(records:RecordItem[],date:string){return records.filter(r=>dateOf(r)===date).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));}
export function distribution(records:RecordItem[]){const bins=[1,2,3,4,5].map(s=>records.filter(r=>r.rating===s).length),n=records.length;return {bins,n,shares:bins.map(v=>n?v/n:0),above:n?(bins[3]+bins[4]+bins[2]/2)/n:0,below:n?(bins[0]+bins[1]+bins[2]/2)/n:0};}
export function dailyRating(records:RecordItem[],date:string,now=new Date()){const rows=dayRecords(records,date);if(!rows.length)return null;return automaticDayScore(date,rows.map(r=>({id:r.id,date,recordedAt:r.at,score:r.rating})),now).rounded;}
export function sortedTags(tags:string[],records:RecordItem[]){const count=(tag:string)=>records.filter(r=>r.tags.includes(tag)).length;return [...tags].sort((a,b)=>count(b)-count(a)||a.localeCompare(b,'ja'));}
export function mergeArchive(current:Archive,incoming:unknown):Archive{const parsed=ArchiveSchema.parse(incoming),map=new Map(current.records.map(r=>[r.id,r]));for(const r of parsed.records){const prior=map.get(r.id);if(prior&&JSON.stringify(prior)!==JSON.stringify(r))throw Error('同じIDの異なる記録があります。元データを保持して中止しました。');map.set(r.id,r);}return validateArchive({format:'sizuku-v1',records:[...map.values()].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)),tags:[...new Set([...current.tags,...parsed.tags,...parsed.records.flatMap(r=>r.tags)])]});}
export function demoArchive(today=todayKey()):Archive{const sequence=[[3,4,3],[4,4,3],[2,3,3],[],[1,2,3],[4,4,5],[],[2,3],[4,5],[2,3],[3,4,3],[5,4,5],[4,3,4],[3,4,5]];const records=sequence.flatMap((ratings,i)=>ratings.map((rating,j)=>({id:`00000000-0000-4000-8000-${String(i*10+j).padStart(12,'0')}`,at:`${shiftDay(today,i-13)}T${String(8+j*3).padStart(2,'0')}:00:00+09:00`,rating,ratingExplicit:true,note:['朝の空気が気持ちよかった。','読みかけの本を、もう一章。','今日はここまで。'][j],tags:[initialTags[(i+j)%5]]})));return {format:'sizuku-v1',records,tags:[...initialTags]};}
