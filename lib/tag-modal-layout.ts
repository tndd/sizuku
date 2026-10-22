export type ModalViewport={left:number;top:number;width:number;height:number;scale:number};

/** Keep modal coordinates in the current layout viewport; never retain rotation geometry. */
export function modalViewport(width:number,height:number,visual?:Partial<ModalViewport>&{offsetLeft?:number;offsetTop?:number}|null):ModalViewport{
 const finite=(value:number|undefined,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
 const left=Math.max(0,Math.min(width,finite(visual?.offsetLeft,0))),top=Math.max(0,Math.min(height,finite(visual?.offsetTop,0)));
 return {left,top,width:Math.max(0,Math.min(width-left,finite(visual?.width,width))),height:Math.max(0,Math.min(height-top,finite(visual?.height,height))),scale:finite(visual?.scale,1)};
}

/** Grow both values: padding alone consumes the journal's flex-before spacer. */
export function heldJournalSpace(padding:number,minHeight:number,initialHeight:number,currentHeight:number){
 const growth=Math.max(0,currentHeight-initialHeight);
 return {padding:padding+growth,minHeight:minHeight+growth};
}
