/** Overlay keyboards need compensation; resize-content browsers already shrink innerHeight. */
export function keyboardInset(layoutHeight:number,visualHeight:number,offsetTop:number,scale:number,focused:boolean){
 const inset=Math.max(0,layoutHeight-visualHeight-Math.max(0,offsetTop));
 return focused&&Math.abs(scale-1)<.02&&inset>120?inset:0;
}
/** Preserve the document point at the composer's top, including user scroll deltas. */
export function anchoredScroll(scrollY:number,previousTop:number,nextTop:number,maxScroll:number){
 return Math.min(Math.max(0,maxScroll),Math.max(0,scrollY+previousTop-nextTop));
}
export function hasAppendedRecord(previous:{count:number;last?:string},next:{count:number;last?:string}){
 return next.count>previous.count&&next.last!==undefined&&next.last!==previous.last;
}

export type ScrollLayout={width:number;height:number;composerTop:number;documentHeight:number};
/** A resize/reflow scroll event is not evidence that the reader left the end. */
export function scrollPinAfterEvent(pinned:boolean,settled:ScrollLayout|undefined,current:ScrollLayout,scrollY:number){
 if(!settled||(['width','height','composerTop'] as const).some(key=>Math.abs(current[key]-settled[key])>.5))return pinned;
 return current.documentHeight-current.height-scrollY<32;
}
