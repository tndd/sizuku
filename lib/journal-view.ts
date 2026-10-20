import type {RecordItem} from './model.ts';
import {shiftDay} from './journal.ts';

export function ratingRange(rows: Pick<RecordItem, 'rating' | 'ratingExplicit'>[]) {
 let min = 5, max = 1, count = 0;
 for (const row of rows) {
  if (!row.ratingExplicit) continue;
  min = Math.min(min, row.rating); max = Math.max(max, row.rating); count++;
 }
 return count ? {min, max, count} : null;
}

export function rangeMark(min: number, max: number, colors: string[]) {
 const height = (max - min) * 20 + 11;
 const stops = Array.from({length: max - min + 1}, (_, i) => {
  const start = i === 0 ? 0 : (i - .5) * 20 + 5.5;
  const end = i === max - min ? height : (i + .5) * 20 + 5.5;
  return `${colors[max - i - 1]} ${start}px ${end}px`;
 });
 return {top: 75 - (max - 3) * 20 - 5.5, height,
  background: min === max ? colors[min - 1] : `linear-gradient(to bottom,${stops.join(',')})`};
}

export type SidebarMonth = {key:string;label:string;days:string[];current:boolean;groups:{key:string;label:string;days:string[];open:boolean}[]};
export function sidebarGroups(days:string[],today:string):SidebarMonth[] {
 const weekday=new Date(`${today}T12:00:00+09:00`).getUTCDay();
 const start=shiftDay(today,-((weekday+6)%7)),end=shiftDay(start,6);
 const months=new Map<string,SidebarMonth>();let previousYear='';
 for(const day of [...new Set(days)].sort().reverse()){
  const key=day.slice(0,7),year=day.slice(0,4),current=key===today.slice(0,7);
  let month=months.get(key);
  if(!month){month={key,label:current||year!==previousYear?`${year}年${day.slice(5,7)}月`:`${Number(day.slice(5,7))}月`,days:[],current,groups:[]};months.set(key,month);previousYear=year;}
  month.days.push(day);
  if(current){const week=day>=start&&day<=end,groupKey=week?'week':'month';let group=month.groups.find(g=>g.key===groupKey);if(!group){group={key:groupKey,label:week?'今週':'今月',days:[],open:true};month.groups.push(group);}group.days.push(day);}
 }
 return [...months.values()].map(month=>({...month,groups:month.groups.sort((a,b)=>a.key==='week'?-1:b.key==='week'?1:0)}));
}
export function dayLabel(day:string){return `${Number(day.slice(-2))}日`;}

export function visibleRecordWindow<T extends {id:string}>(records:T[], limit:number, focusedId=''):T[] {
 const index=focusedId?records.findIndex(record=>record.id===focusedId):-1;
 const start=index<0?Math.max(0,records.length-limit):Math.max(0,Math.min(index-Math.floor(limit/2),records.length-limit));
 return records.slice(start,start+limit);
}
