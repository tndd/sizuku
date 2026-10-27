import type {RecordItem} from './model';

/** 記録リストの線は、表示順で隣り合う記録の間をすべて実線グラデーションで
 * つなぐ（モック確定形 2026-10-28）。時刻差や日またぎで線種は変えない。
 * 実際に線を引けるか（丸の並びの向きなど幾何の都合）は描画側で判定する。 */
export function timelineConnection(_previous:RecordItem,_current:RecordItem,_dayOf:(record:RecordItem)=>string):'solid' {
 return 'solid';
}
