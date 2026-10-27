/** Overlay keyboards need compensation; resize-content browsers already shrink innerHeight. */
export function keyboardInset(layoutHeight:number,visualHeight:number,offsetTop:number,scale:number,focused:boolean){
 const inset=Math.max(0,layoutHeight-visualHeight-Math.max(0,offsetTop));
 return focused&&Math.abs(scale-1)<.02&&inset>120?inset:0;
}
/** Preserve the document point at the composer's top, including user scroll deltas. */
export function anchoredScroll(scrollY:number,previousTop:number,nextTop:number,maxScroll:number){
 return Math.min(Math.max(0,maxScroll),Math.max(0,scrollY+previousTop-nextTop));
}
/** 記録がちょうど1件増えたときだけ true。まとめて取り込んだ・復元した場合は
 * 追随しない。増えた記録はリスト先頭側（新しい日）の組に入る。 */
export function hasAppendedRecord(previous:{count:number;last?:string},next:{count:number;last?:string}){
 return next.count-previous.count===1;
}

export type ScrollLayout={width:number;height:number;composerTop:number;documentHeight:number};
/** 記録リストは新しい日が上＝先頭固定。末尾ではなく先頭からの距離で
 * ピン留めを判定する。レイアウトが落ち着いていない間の scroll は
 * リサイズ由来として前回のピンを維持する（従来どおり）。 */
export function scrollPinAfterEvent(pinned:boolean,settled:ScrollLayout|undefined,current:ScrollLayout,scrollY:number){
 if(!settled||(['width','height','composerTop'] as const).some(key=>Math.abs(current[key]-settled[key])>.5))return pinned;
 return scrollY<32;
}
