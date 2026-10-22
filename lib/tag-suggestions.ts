import type {Catalog} from './tags';

export function normalizeTagQuery(value:string):string {
 return value.normalize('NFKC').toLowerCase().trim();
}

export type TagSuggestion={name:string;source:string;start:number|null;end:number|null;query:string};
const tokenPattern=/[^\s、。！？!?，,；;：:「」『』()（）]+/gu;

/** Keep normalized matching separate from the exact UTF-16 span in the textarea. */
function queryMap(note:string){
 const text=note.normalize('NFKC').toLowerCase(),boundaries=new Map<number,number>();
 if(typeof Intl.Segmenter!=='function')return {text,boundaries};
 boundaries.set(0,0);
 let offset=0;
 for(const {segment,index} of new Intl.Segmenter('ja',{granularity:'grapheme'}).segment(note)){
  offset+=segment.normalize('NFKC').toLowerCase().length;
  boundaries.set(offset,index+segment.length);
 }
 return {text,boundaries};
}

/** Literal mentions keep their ranking; partial queries still use the final token. */
export function tagSuggestions(note:string,catalog:Catalog,chosen:readonly string[],limit=6):TagSuggestion[] {
 const normalized=normalizeTagQuery(note);
 if(!normalized||chosen.length>=20)return [];
 const {text,boundaries}=queryMap(note),tokens=[...text.matchAll(tokenPattern)],token=tokens.at(-1);
 const selected=new Set(chosen);
 return catalog.tags.flatMap((tag,index)=>{
  if(tag.archived||selected.has(tag.name))return [];
  const name=normalizeTagQuery(tag.name);
  if(!name)return [];
  const mention=text.lastIndexOf(name);
  const score=name===normalized?0:mention>=0?1:token&&name.startsWith(token[0])?2:token&&name.includes(token[0])?3:4;
  if(score>=4)return [];
  // Prefer the final partial query even when the same tag also occurs in earlier prose.
  const useToken=!!token&&name.includes(token[0]);
  const matchStart=useToken?token.index:mention,matchEnd=matchStart+(useToken?token[0].length:name.length);
  const start=boundaries.get(matchStart)??null,end=boundaries.get(matchEnd)??null;
  // Keep the suggestion but preserve text if matching would split a compatibility glyph.
  const safe=start!==null&&end!==null&&start<end;
  return [{name:tag.name,source:note,start:safe?start:null,end:safe?end:null,query:safe?note.slice(start,end):'',score,index}];
 }).sort((a,b)=>a.score-b.score||a.index-b.index).slice(0,Math.max(0,Math.min(6,Math.floor(limit)||0)))
  .map(({name,source,start,end,query})=>({name,source,start,end,query}));
}

export function suggestTags(note:string,catalog:Catalog,chosen:readonly string[],limit=6):string[] {
 return tagSuggestions(note,catalog,chosen,limit).map(tag=>tag.name);
}

/** A stale, duplicate, removed or archived suggestion must never consume draft text. */
export function consumeTagSuggestion(note:string,catalog:Catalog,chosen:readonly string[],suggestion:TagSuggestion,selectionStart=note.length,selectionEnd=selectionStart){
 if(note!==suggestion.source)return null;
 const current=tagSuggestions(note,catalog,chosen).find(tag=>tag.name===suggestion.name);
 if(!current||current.start!==suggestion.start||current.end!==suggestion.end||current.query!==suggestion.query)return null;
 const {start,end}=current;
 if(start===null||end===null)return {note,chosen:[...chosen,suggestion.name],selectionStart,selectionEnd};
 const position=(value:number)=>{const cursor=Math.max(0,Math.min(note.length,value));return cursor<=start?cursor:cursor<end?start:cursor-(end-start);};
 return {note:note.slice(0,start)+note.slice(end),chosen:[...chosen,suggestion.name],selectionStart:position(selectionStart),selectionEnd:position(selectionEnd)};
}

/** Match the existing picker: +/- one, decrement floor one, preserve valid fractions. */
export function stepSuggestionQuantity(quantity:number,change:-1|1):number {
 if(!Number.isFinite(quantity)||quantity<=0||quantity>1000000)return quantity;
 if(change===-1&&quantity<=1)return quantity;
 return Math.max(1,Math.min(1000000,quantity+change));
}
