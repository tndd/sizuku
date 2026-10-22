/** The native range remains keyboard-operable; pointer-only focus retention uses the same 1–5 steps. */
export function ratingAtPointer(clientX:number,left:number,width:number){
 if(!Number.isFinite(clientX)||!Number.isFinite(left)||!Number.isFinite(width)||width<=0)return 3;
 return Math.max(1,Math.min(5,Math.round(1+(clientX-left)/width*4)));
}
