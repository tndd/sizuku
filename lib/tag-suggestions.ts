import type {Catalog} from './tags';

export function normalizeTagQuery(value:string):string {
 return value.normalize('NFKC').toLowerCase().trim();
}

/** Literal matching only; no inferred synonyms, new tags, or changes to prose. */
export function suggestTags(note:string,catalog:Catalog,chosen:readonly string[],limit=6):string[] {
 const text=normalizeTagQuery(note);
 if(!text||chosen.length>=20)return [];
 const token=text.split(/[\s、。！？!?，,；;：:「」『』()（）]+/u).filter(Boolean).at(-1)??'';
 const selected=new Set(chosen);
 return catalog.tags.flatMap((tag,index)=>{
  if(tag.archived||selected.has(tag.name))return [];
  const name=normalizeTagQuery(tag.name);
  if(!name)return [];
  const score=name===text?0:text.includes(name)?1:token&&name.startsWith(token)?2:token&&name.includes(token)?3:4;
  return score<4?[{name:tag.name,score,index}]:[];
 }).sort((a,b)=>a.score-b.score||a.index-b.index).slice(0,Math.max(0,Math.min(6,Math.floor(limit)||0))).map(tag=>tag.name);
}
