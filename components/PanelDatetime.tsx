'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Calendar,Clock} from 'lucide-react';
import {tokyoDateInputValue,tokyoTimeInputValue,tokyoDigestLabel,recordAtFromTokyoParts,assertRecordAtNotFuture} from '../lib/record-time.ts';

// タグパネルの「日時を指定」（モック sizuku-37、本人の承認形）: 普段は
// 小さい時計アイコンだけを出し、押すと日付と時刻を編集するポップアップ
// が開く。OK で確定するとアイコンの場所がダイジェスト表示
// （例: 11/1 9:03）に変わり、設定値は常時見える。ポップアップは
// シートのスクロールに切り取られないよう body へポータルする
// （SheetRatingSelect の前例）。日付と時刻は編集画面と同じく別々の
// 欄・別々のピッカーにし、変換と検証も record-time の同じ仕組みを
// 通す（月と時の取り違えを構造で防ぐ）。キャンセルと背景タップは
// 変更を捨て、確定は OK のときだけ。「いまに戻す」は設定を取り消す。
export default function PanelDatetime({value,onChange,disabled=false}:{value:string|null;onChange:(at:string|null)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false),[date,setDate]=useState(''),[time,setTime]=useState(''),[error,setError]=useState('');
 const trigger=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null);
 function openPopup(){
  const base=value??new Date().toISOString();
  setDate(tokyoDateInputValue(base));setTime(tokyoTimeInputValue(base));setError('');setOpen(true);
 }
 function closePopup(focus:boolean){setOpen(false);if(focus)trigger.current?.focus({preventScroll:true});}
 // 開いている間の外側 pointerdown はキャンセル扱い（変更を捨てて閉じる）。
 useEffect(()=>{
  if(!open)return;
  function outside(e:PointerEvent){const target=e.target as Node;if(!popup.current?.contains(target)&&!trigger.current?.contains(target))closePopup(false);}
  document.addEventListener('pointerdown',outside,true);
  return()=>document.removeEventListener('pointerdown',outside,true);
 },[open ]);
 // 開いたら日付欄へフォーカスを移す。シート側のフォーカス封じ込めは、
 // data-sheet-datetime を付けたこのポータル内を例外として扱う。
 useEffect(()=>{if(open)popup.current?.querySelector<HTMLInputElement>('input[type=date]')?.focus({preventScroll:true});},[open ]);
 function confirm(){
  try{const at=recordAtFromTokyoParts(date,time);assertRecordAtNotFuture(at);onChange(at);closePopup(true);}
  catch(e){setError((e as Error).message);}
 }
 function resetToNow(){onChange(null);closePopup(true);}
 // Tab はポップアップの中で循環させ、Escape はポップアップだけを閉じる
 // （シート側のキー処理へは伝播させない）。
 function trapKeys(e:React.KeyboardEvent){
  if(e.key==='Escape'){e.stopPropagation();closePopup(true);return;}
  if(e.key!=='Tab'||!popup.current)return;
  e.stopPropagation();
  const items=[...popup.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')].filter(el=>el.getClientRects().length);
  if(!items.length)return;
  const first=items[0],last=items[items.length-1],active=document.activeElement;
  if(e.shiftKey&&active===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
 }
 const today=tokyoDateInputValue(new Date().toISOString());
 return <>
  {value?<button type="button" ref={trigger} className="panel-datetime-digest" disabled={disabled} aria-label={`日時を指定：${tokyoDigestLabel(value)}`} onClick={openPopup}>{tokyoDigestLabel(value)}</button>
  :<button type="button" ref={trigger} className="panel-datetime-clock" disabled={disabled} aria-label="日時を指定" onClick={openPopup}><Clock size={16} aria-hidden="true"/></button>}
  {open&&createPortal(<div className="panel-datetime-scrim" data-sheet-datetime onClick={e=>{if(e.target===e.currentTarget)closePopup(false);}}>
   <div ref={popup} className="panel-datetime-pop" role="dialog" aria-modal="true" aria-label="記録の日時" onKeyDown={trapKeys}>
    <h3>記録の日時</h3>
    <div className="panel-datetime-fields">
     <label className="panel-datetime-field is-date"><Calendar size={16} aria-hidden="true"/><input type="date" aria-label="記録の日付" value={date} max={today} disabled={disabled} onChange={e=>setDate(e.target.value)}/></label>
     <label className="panel-datetime-field"><Clock size={16} aria-hidden="true"/><input type="time" aria-label="記録の時刻" value={time} disabled={disabled} onChange={e=>setTime(e.target.value)}/></label>
    </div>
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="panel-datetime-now"><button type="button" onClick={resetToNow}>いまに戻す</button></div>
    <div className="panel-datetime-actions">
     <button type="button" className="panel-datetime-cancel" onClick={()=>closePopup(true)}>キャンセル</button>
     <button type="button" className="panel-datetime-ok" onClick={confirm}>OK</button>
    </div>
   </div>
  </div>,document.body)}
 </>;
}
