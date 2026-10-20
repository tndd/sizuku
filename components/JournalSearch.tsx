'use client';
import {useMemo,useState} from 'react';
import {Search,X,Tag as TagIcon} from 'lucide-react';
import {searchRecords,suggestedTags} from '../lib/journal-search';
import type {RecordItem} from '../lib/model';
import type {Catalog} from '../lib/tags';
import {TagBrowser,TagMark} from './TagControls';
import JournalEntry from './JournalEntry';

export default function JournalSearch({records,catalog,usage,query,onQuery,tag,onTag,local,colors,bubbleColors,onOpen}:{records:RecordItem[];catalog:Catalog;usage:Record<string,number>;query:string;onQuery:(value:string)=>void;tag:string;onTag:(value:string)=>void;local:boolean;colors:string[];bubbleColors:string[];onOpen:(record:RecordItem)=>void}) {
 const [expanded,setExpanded]=useState(false),[limit,setLimit]=useState(50);
 const results=useMemo(()=>searchRecords(records,query,tag),[records,query,tag]);
 const suggestions=useMemo(()=>suggestedTags(catalog,query,tag),[catalog,query,tag]);
 function select(value:string){onTag(value);onQuery('');setLimit(50);}
 return <section className="search-screen" aria-label="記録を検索">
  <div className="search-field"><Search size={18} aria-hidden="true"/><input type="search" aria-label="ことば・タグを検索" placeholder="ことば・タグを検索" autoComplete="off" value={query} onFocus={()=>setExpanded(true)} onChange={e=>{onQuery(e.target.value);setLimit(50);}}/>{query&&<button aria-label="検索文字を消す" onClick={()=>onQuery('')}><X size={18}/></button>}</div>
  {tag&&<div className="search-filter"><button onClick={()=>onTag('')} aria-label={`${tag}の絞り込みを解除`}><TagMark catalog={catalog} name={tag}/><X size={14}/></button></div>}
  {suggestions.length>0&&<section className="tag-suggestions" aria-label="タグの候補"><h2>タグの候補</h2>{suggestions.map(t=><button key={t.name} onClick={()=>select(t.name)}><TagMark catalog={catalog} name={t.name}/><span>{usage[t.name]??0}件</span></button>)}</section>}
  <TagBrowser catalog={catalog} usage={usage} expanded={expanded} onExpanded={setExpanded} onSelect={select} heading="タグから探す"/>
  <p className="search-count" role="status">{query||tag?'検索結果':'最近の記録'} · {results.length}件</p>
  <div className="search-results">{results.slice(0,limit).map(record=><div className="search-result" key={record.id}><button className="search-open" onClick={()=>onOpen(record)} aria-label={`${new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',month:'long',day:'numeric'}).format(new Date(record.at))}の記録を開く`}><span>{new Intl.DateTimeFormat('ja',{timeZone:local?undefined:'Asia/Tokyo',year:'numeric',month:'long',day:'numeric'}).format(new Date(record.at))}</span><span>記録を開く ›</span></button><JournalEntry record={record} catalog={catalog} local={local} colors={colors} bubbleColors={bubbleColors} onTag={select}/></div>)}</div>
  {!results.length&&<p className="search-empty"><TagIcon size={20} aria-hidden="true"/>見つかりませんでした</p>}
  {results.length>limit&&<button className="pill" onClick={()=>setLimit(n=>n+50)}>さらに50件表示</button>}
 </section>;
}
