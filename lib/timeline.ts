import type {RecordItem} from './model';

/** 隣り合う記録の線の種類（PR #104 以前の仕様に復帰、2026-10-28 本人指示）。
 * 時系列で前→後の間隔が6時間以内（ちょうど6時間を含む）なら日をまたいでも
 * 実線でつなぎ、6時間を超えたら同日は点線、日をまたぐ場合は線を引かない。
 * 間隔が不正・負のときは線を引かない。 */
export function timelineConnection(previous:RecordItem,current:RecordItem,dayOf:(record:RecordItem)=>string):'solid'|'dotted'|null {
 const elapsed=Date.parse(current.at)-Date.parse(previous.at);
 if(!Number.isFinite(elapsed)||elapsed<0)return null;
 if(elapsed<=6*60*60*1000)return 'solid';
 return dayOf(previous)===dayOf(current)?'dotted':null;
}
