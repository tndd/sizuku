// Approved B palette: retain each color around its rating, blend only at boundaries.
// Variables are scoped to the composer popup so saved records keep their own colors.
export const moodSliderGradient='linear-gradient(to right,var(--mood-1) 0% 7%,var(--mood-2) 18% 32%,var(--mood-3) 43% 57%,var(--mood-4) 68% 82%,var(--mood-5) 93% 100%)';

export function moodSliderColor(value:number):string {
 const position=(Math.max(1,Math.min(5,Number.isFinite(value)?value:3))-1)*25;
 for(let index=0;index<4;index++){
  const start=7+25*index,end=start+11;
  if(position<=start)return `var(--mood-${index+1})`;
  if(position<end){
   const percent=Number(((end-position)/11*100).toFixed(4));
   return `color-mix(in srgb,var(--mood-${index+1}) ${percent}%,var(--mood-${index+2}))`;
  }
 }
 return 'var(--mood-5)';
}
