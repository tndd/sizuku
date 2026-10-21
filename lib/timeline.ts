import type {RecordItem} from './model';

/** Presentation only: retain the existing inclusive six-hour solid connection. */
export function timelineConnection(previous:RecordItem,current:RecordItem,dayOf:(record:RecordItem)=>string):'solid'|'dotted'|null {
 const elapsed=Date.parse(current.at)-Date.parse(previous.at);
 if(!Number.isFinite(elapsed)||elapsed<0)return null;
 if(elapsed<=6*60*60*1000)return 'solid';
 return dayOf(previous)===dayOf(current)?'dotted':null;
}
