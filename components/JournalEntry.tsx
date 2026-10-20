import type {RecordItem} from '../lib/model';
import {ratingLabels} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagMark,quantityOf} from './TagControls';

export default function JournalEntry({record:r,catalog,bubbleColors,colors,local=false,onTag}:{record:RecordItem;catalog:Catalog;bubbleColors:string[];colors:string[];local?:boolean;onTag?:(tag:string)=>void}) {
 const primary = !r.note.trim() && r.tags.length > 0;
 return <article className={`journal-entry ${primary?'tags-primary':''}`} data-record-id={r.id}>
  <div className="entry-main">
   <time dateTime={r.at}>{new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date(r.at))}</time>
   {r.note.trim()?<div className="bubble" style={{background:bubbleColors[r.rating-1],color:'#242824'}}><p>{r.note}</p></div>:<span className="entry-rating-bar" style={{background:r.ratingExplicit?colors[r.rating-1]:bubbleColors[2]}} role="img" aria-label={r.ratingExplicit?`体調：${ratingLabels[r.rating-1]}`:'体調は未選択'}/>}
  </div>
  {r.tags.length>0&&<div className="entry-tags">{r.tags.map(tag=><button type="button" key={tag} onClick={()=>onTag?.(tag)} aria-label={`${tag}で検索`}><TagMark catalog={catalog} name={tag} quantity={quantityOf(r.quantities,tag)}/></button>)}</div>}
  {r.note.trim()&&<span className="sr-only">{r.ratingExplicit?ratingLabels[r.rating-1]:'体調は未選択'}</span>}
 </article>;
}
