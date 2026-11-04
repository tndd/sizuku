'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {addRecord,updateRecord,deleteRecord,saveCatalog,readArchive,importArchive} from '../lib/storage';
import {catalogFor,replaceCatalog,tagValue,dayTitle,dailyRating,recordRating,dateOf,localDateOf,dayRecords,emptyArchive,demoArchive,ratingLabels,sortedTags,todayKey,shiftDay,type RecordItem,type Archive} from '../lib/model';
import {automaticDayScore,calendarPreferences,comparisonDates,relativeColor,relativePercentile,relativeScale,COMPARISON_PERIODS,type CalendarPreferences} from '../lib/calendar-scoring';
import Statistics from './Statistics';
import {syncBrowserTheme} from '../lib/browser-theme';
import {useSidebarSwipe} from './useSidebarSwipe';
import {useJournalScroll} from './useJournalScroll';
import {useTagPickerModal} from './useTagPickerModal';
import RatingRangeChart from './RatingRangeChart';
import TagCharts,{useTagCharts} from './TagCharts';
import {formatTagChartValue} from '../lib/tag-charts';
import {lightRatingColors,darkRatingColors,lightBubbleColors,darkBubbleColors,themes,tagDotFillOptions,tagDotFillStorageKey,parseTagDotFill,sizeSettingsStorageKey,defaultSizeSettings,parseSizeSettings,type SizeSettings,type Theme} from '../lib/appearance';
import {sidebarGroups,dayLabel,visibleRecordWindow} from '../lib/journal-view';
import {timelineConnection} from '../lib/timeline';
import RepositorySync from './RepositorySync';
import {localTodayKey} from '../lib/demo';
import {TagPicker,TagManager,TagMark,quantityOf} from './TagControls';
import {tagSuggestions,consumeTagSuggestion,stepSuggestionQuantity,type TagSuggestion} from '../lib/tag-suggestions';
import type {Catalog} from '../lib/tags';
import SheetRatingSelect from './SheetRatingSelect';
import PanelDatetime from './PanelDatetime';
import JournalEntry from './JournalEntry';
import JournalTimeline from './JournalTimeline';
import JournalEditor from './JournalEditor';
import JournalSearch from './JournalSearch';
import JournalComposer from './JournalComposer';
import {brandIconLargeDataUrl} from '../lib/brand-icon';
import {sidebarIconDataUrl} from '../lib/brand-variants';
import {Menu,Search,BookOpen,CalendarDays,ChartNoAxesCombined,Tags,Settings,MoreVertical,Check} from 'lucide-react';
type Screen='検索'|'記録'|'カレンダー'|'統計'|'タグ'|'設定';
const navigation=[{label:'記録',Icon:BookOpen},{label:'検索',Icon:Search},{label:'カレンダー',Icon:CalendarDays},{label:'統計',Icon:ChartNoAxesCombined},{label:'タグ',Icon:Tags},{label:'設定',Icon:Settings}] as const;
// 日付見出しは3段構え（骨格はモック sizuku-15 パターンT改、
// 2026-10-29 承認）:
// 年帯「2025年」／月帯「12月」／日の見出し「15日」＋曜日、件数は右端。
// 寸法はモック sizuku-33 の「1つの比例系」（B段を試行、2026-10-31。
// CSS 側）: 基準単位 u＝clamp(20px, 4.87vw, 26px) から 時＝u／分＝
// 0.65u／日＝2.0u／曜日＝0.42×日／月＝1.449×日／年＝2.0×日 を引き、
// 件数は 11px 固定。比率（日÷時 2.00・年÷月 1.38・月÷日 1.45）は
// clamp の両端でも含め全幅で固定される。例外は年帯だけで、本文が
// 帯の幅に収まらない場合に限ってその帯を縮める（下の YearBand）。
// 帯は、その年・その月が表示リストで初めて現れる日セクションの
// 上にだけ出す（先頭セクションには文脈アンカーとして両方出す。「以前の記録」
// で範囲が広がれば全体から再計算される）。帯は日カードの外（カードの上、
// 背景の上）に置き、カードの中は日の見出しと記録だけにする（カードは
// 「日」という単位だけ、という本人の確定 2026-10-31）。帯同士の間は
// 年寸法への比例のまま（CSS 側: 年→月＝年×0.6667＜年ブロックの上
// ＝年×1.0417、リスト先頭のブロックだけ×0.1875）。日曜日は日の見出し全体
// （数字＋「日」＋曜日）を あか #CC473D にする（帯と件数には付けない）。
// 従来の「M月／曜日」2行の添え字と、今年以外の年表示は廃止。日付キーは
// YYYY-MM-DD（正午UTCで読めば曜日がずれない）。
// 年帯だけの縮小例外（本人の追加措置、2026-10-31）: 比例系の寸法が
// 原則で、年帯の本文（「2026年」）が帯の幅に収まらない場合に限って、
// その年帯だけを実測の比で収まる寸法へ縮める。収まる幅ではインライン
// の寸法を持たず、CSS の比例系の値そのままで描く。判定は実測ベース:
// 自然な寸法での scrollWidth が clientWidth を超えたときだけ、
// 超過比の逆数をフォント寸法へかける（字間も em 単位なので本文幅は
// 寸法に比例し、1回で収まる）。幅の変化（リサイズ）とフォントの
// 読み込み完了のたびに測り直す。
function YearBand({first,text}:{first:boolean;text:string}){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const el=ref.current;if(!el)return;
  const fit=()=>{
   el.style.fontSize='';
   const natural=el.scrollWidth,avail=el.clientWidth;
   if(natural>avail){
    const base=parseFloat(getComputedStyle(el).fontSize);
    el.style.fontSize=`${(base*avail/natural).toFixed(2)}px`;
   }
  };
  fit();
  window.addEventListener('resize',fit);
  document.fonts?.ready.then(fit,()=>{});
  return()=>window.removeEventListener('resize',fit);
 },[text]);
 return <div ref={ref} className={`year-band${first?' is-first':''}`}>{text}</div>;
}
// 帯（年・月）はカードの外に出すため、日の見出しとは別に組み立てる。
// 帯を出すかどうかはセクション側（カードの包みの margin の有無）も
// 必要とするので、判定結果ごと返す。
const dayBands=(day:string,first:boolean,prevDay:string|undefined)=>{
 const showYear=first||prevDay===undefined||prevDay.slice(0,4)!==day.slice(0,4);
 const showMonth=first||prevDay===undefined||prevDay.slice(0,7)!==day.slice(0,7);
 return {showYear,showMonth,node:<>
  {showYear&&<YearBand first={first} text={`${day.slice(0,4)}年`}/>}
  {showMonth&&<div className="month-band">{Number(day.slice(5,7))}月</div>}
 </>};
};
const dayHeading=(day:string,count:number)=>{
 const weekday='日月火水木金土'[new Date(`${day}T12:00:00Z`).getUTCDay()];
 return <div className={`day-heading${weekday==='日'?' is-sunday':''}`}><span className="day-num">{Number(day.slice(-2))}日</span><span className="day-weekday">{weekday}曜日</span><span className="day-count">{count}件</span></div>;
};
// 比例余白（暫定採用、2026-10-28）: 同じ日の中で、上の記録の下端から時刻行までの
// 余白を2件の時間間隔で変える。近い記録は詰まり、空いた記録の前は広く空く。
const entryGapPx=(elapsedMs:number):number=>{const minutes=elapsedMs/60000;return minutes<=30?9:minutes<=60?14:minutes<=120?18:minutes<=240?24:minutes<=480?30:35;};
// 大きさ設定の見本（Issue #152、モック sizuku-62 の並び）。固定のサンプルで、
// 本人の記録データは使わない。点はタグのグループ色、尾はタグ自身の色。
const sizeSampleChips:{label:string;quantity?:number;dot:string;cap:string}[]=[
 {label:'睡眠',quantity:5,dot:'#2e9e77',cap:'#63aed6'},
 {label:'音楽',dot:'#2e9e77',cap:'#2e9e77'},
 {label:'散歩',quantity:2,dot:'#8a54c2',cap:'#e0a80c'},
 {label:'受診',dot:'#2e9e77',cap:'#63aed6'},
];
const fmtSizePx=(v:number):string=>String(Math.round(v*100)/100);
export default function Journal(){
 const [screen,setScreen]=useState<Screen>('記録'),[archive,setArchive]=useState<Archive>(emptyArchive),[ready,setReady]=useState(false),[demo,setDemo]=useState(false),[theme,setTheme]=useState<Theme>('system'),[themeReady,setThemeReady]=useState(false),[systemDark,setSystemDark]=useState(false),[sidebar,setSidebar]=useState(false),[picker,setPicker]=useState(false),[rating,setRating]=useState(3),[note,setNote]=useState(''),[chosen,setChosen]=useState<string[]>([]),[newTag,setNewTag]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[selectedDay,setSelectedDay]=useState(''),[month,setMonth]=useState(todayKey().slice(0,7)),[filter,setFilter]=useState(''),[details,setDetails]=useState(''),[method,setMethod]=useState('事前の状態を考慮');
 const [editingRecord,setEditingRecord]=useState<RecordItem|null>(null);
 const [sendFx,setSendFx]=useState<{id:string;nonce:number}|null>(null);
 const [demoSession,setDemoSession]=useState<{day:string;archive:Archive}|null>(null);
 const [tagStyle,setTagStyle]=useState<'pill'|'underline'|'dot'>('pill'),[tagStyleReady,setTagStyleReady]=useState(false),[viewMenu,setViewMenu]=useState(false);
 const [tagDotFill,setTagDotFill]=useState<number>(60),[tagDotFillReady,setTagDotFillReady]=useState(false);
 const [sizes,setSizes]=useState<SizeSettings>(defaultSizeSettings),[sizesReady,setSizesReady]=useState(false);
 const chipSampleRef=useRef<HTMLSpanElement>(null),[chipSampleHeight,setChipSampleHeight]=useState<number|null>(null);
 const viewMenuRef=useRef<HTMLDivElement>(null),viewMenuTrigger=useRef<HTMLButtonElement>(null);
 const openSidebar=useCallback(()=>setSidebar(true),[]);
 useSidebarSwipe(sidebar||picker||!!details||!!editingRecord,openSidebar);
 const [syncRevision,setSyncRevision]=useState(0),[syncMessage,setSyncMessage]=useState('');
 const [quantities,setQuantities]=useState<Record<string,number>>({});
 const tagCharts=useTagCharts(demo);
 const menuTrigger=useRef<HTMLButtonElement>(null),drawer=useRef<HTMLDivElement>(null);
 const timelineRef=useRef<HTMLElement>(null);
 const [sidebarPresent,setSidebarPresent]=useState(false),[query,setQuery]=useState(''),[searchTag,setSearchTag]=useState(''),[returnToSearch,setReturnToSearch]=useState(false),[focusedRecord,setFocusedRecord]=useState('');
 useEffect(()=>{if(sidebar){setSidebarPresent(true);return;}const timer=setTimeout(()=>setSidebarPresent(false),380);return()=>clearTimeout(timer);},[sidebar]);
 const [pickerPresent,setPickerPresent]=useState(false);
 useEffect(()=>{if(picker){setPickerPresent(true);return;}const timer=setTimeout(()=>setPickerPresent(false),340);return()=>clearTimeout(timer);},[picker]);
 useEffect(()=>{if(sidebar&&sidebarPresent)drawer.current?.querySelector<HTMLButtonElement>('nav button')?.focus();},[sidebar,sidebarPresent]);
 useEffect(()=>{if(!sidebar&&sidebarPresent)menuTrigger.current?.focus({preventScroll:true});},[sidebar,sidebarPresent]);
 const [pickerAt,setPickerAt]=useState<string|null>(null);
 const realDraft=useRef({note:'',chosen:[] as string[],quantities:{} as Record<string,number>,rating:3,pickerAt:null as string|null});
 const saving=useRef(false),file=useRef<HTMLInputElement>(null),tail=useRef<HTMLDivElement>(null);
 const [deviceToday,setDeviceToday]=useState(localTodayKey),[visibleLimit,setVisibleLimit]=useState(100);
 const today=demo?deviceToday:todayKey(),recordDay=demo?localDateOf:dateOf;
 const data=useMemo(()=>demo?(demoSession&&demoSession.day===today?demoSession.archive:demoArchive(today,true)):archive,[demo,demoSession,today,archive]);
 // Catalog edits made in demo (e.g. creating a tag from the picker) are kept
 // in an in-memory session keyed to the demo day: they apply to the
 // fictional archive only, roll over with the demo data when the day
 // changes, and are dropped when demo ends. The real archive is never
 // written from demo.
 useEffect(()=>{if(!demo)setDemoSession(null);},[demo]);
 const dark=theme==='dark'||(theme==='system'&&systemDark);
 const bubbleColors=dark?darkBubbleColors:lightBubbleColors;
 const catalog=useMemo(()=>catalogFor(data),[data]),colors=dark?darkRatingColors:lightRatingColors;
 const byDay=useMemo(()=>{const map=new Map<string,typeof data.records>();for(const record of data.records){const day=recordDay(record),rows=map.get(day)??[];rows.push(record);map.set(day,rows);}return map;},[data,demo]);
 const rowsFor=(day:string)=>byDay.get(day)??[];
 const usage=useMemo(()=>Object.fromEntries(data.tags.map(t=>[t,data.records.filter(r=>r.tags.includes(t)).length])),[data]);
 // パネル内のおすすめタグ（候補チップ）: 候補は本体の入力欄にしか無く、
 // PR #128 で入力の主経路がパネルへ移ってからは、パネルで打つと候補が
 // 一切出なくなっていた。計算・消費・数量の規則は本体と同一の
 // lib/tag-suggestions をそのまま使い、見た目も本体の
 // .composer-suggestions のクラスをそのまま使う。表示条件も本体に
 // 揃える（IME 変換中は出さない／Escape で消して打ち直すまで出さない／
 // 文章を変えたら再計算）。本体の「入力欄にフォーカスがある間」は、
 // シート全体が編集面であるパネルでは「パネルが開いている間」と
 // 読み替える。消費はパネルのテキストエリアの選択範囲を使い、本体と
 // 同型のポインタ保持（remember／activate）を挟む。
 const [pickerComposing,setPickerComposing]=useState(false),[pickerSuggestionDismissed,setPickerSuggestionDismissed]=useState(false);
 const pickerComposingNow=useRef(false),pickerPointerSuggestion=useRef<{suggestion:TagSuggestion;quantity:number;change:-1|0|1}|null>(null);
 const [pickerSuggestionDraft,setPickerSuggestionDraft]=useState<{source:string;quantities:Record<string,number>}>({source:'',quantities:{}});
 const pickerNoteInput=useRef<HTMLTextAreaElement>(null);
 const pickerPendingSelection=useRef<{note:string;start:number;end:number;direction:'forward'|'backward'|'none'}|null>(null);
 const pickerCandidateQuantity=(name:string)=>quantityOf(pickerSuggestionDraft.source===note?pickerSuggestionDraft.quantities:undefined,name);
 const pickerSuggestions=picker&&!pickerComposing&&!pickerSuggestionDismissed&&ready&&!busy?tagSuggestions(note,catalog,chosen):[];
 useLayoutEffect(()=>{
  const selection=pickerPendingSelection.current;pickerPendingSelection.current=null;
  if(selection&&selection.note===note&&pickerNoteInput.current){pickerNoteInput.current.focus({preventScroll:true});pickerNoteInput.current.setSelectionRange(selection.start,selection.end,selection.direction);}
 },[note]);
 function choosePickerSuggestion(suggestion:TagSuggestion,quantity:number){
  const textarea=pickerNoteInput.current;
  if(busy||!ready||pickerComposingNow.current||!textarea||textarea.value!==note||!Number.isFinite(quantity)||quantity<=0||quantity>1000000)return;
  const next=consumeTagSuggestion(note,catalog,chosen,suggestion,textarea.selectionStart,textarea.selectionEnd);
  if(!next)return;
  pickerPendingSelection.current={note:next.note,start:next.selectionStart,end:next.selectionEnd,direction:textarea.selectionDirection};
  const q={...quantities};if(quantity===1)delete q[suggestion.name];else q[suggestion.name]=quantity;
  setPickerSuggestionDraft({source:next.note,quantities:{}});setChosen(next.chosen);setQuantities(q);setNote(next.note);
  if(next.note===note){pickerPendingSelection.current=null;textarea.focus({preventScroll:true});}
 }
 function rememberPickerSuggestion(e:React.PointerEvent<HTMLButtonElement>,suggestion:TagSuggestion,quantity:number,change:-1|0|1){
  e.preventDefault();pickerPointerSuggestion.current={suggestion,quantity,change};
 }
 function activatePickerSuggestion(suggestion:TagSuggestion,quantity:number,change:-1|0|1,detail:number){
  const pointer=pickerPointerSuggestion.current;
  const action=detail>0&&pointer?.suggestion.name===suggestion.name&&pointer.change===change?pointer:{suggestion,quantity,change};
  pickerPointerSuggestion.current=null;
  if(action.change===0){choosePickerSuggestion(action.suggestion,action.quantity);return;}
  if(busy||!ready||pickerComposingNow.current||pickerNoteInput.current?.value!==note||!consumeTagSuggestion(note,catalog,chosen,action.suggestion))return;
  setPickerSuggestionDraft(previous=>{
   const q=previous.source===note?previous.quantities:{};
   return {source:note,quantities:{...q,[action.suggestion.name]:stepSuggestionQuantity(quantityOf(q,action.suggestion.name),action.change as -1|1)}};
  });
 }
 const tags=useMemo(()=>sortedTags(data.tags,data.records),[data]),days=useMemo(()=>[...byDay.keys()].sort().reverse(),[byDay]);
 useEffect(()=>{const refresh=()=>setDeviceToday(old=>{const next=localTodayKey();if(old!==next)setMonth(month=>month===old.slice(0,7)?next.slice(0,7):month);return next;});const timer=setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[]);
 useEffect(()=>{if(process.env.NEXT_PUBLIC_SIZUKU_PREVIEW==='true'){setDemo(true);setMonth(localTodayKey().slice(0,7));}let live=true;readArchive().then(a=>{if(live){setArchive(a);setReady(true);}}).catch(e=>setError(e.message));let t:string|null=null;try{t=localStorage.getItem('sizuku-theme');}catch{}setTheme(t==='dark'||t==='light'?t:'system');let ts:string|null=null;try{ts=localStorage.getItem('sizuku-tag-style');}catch{}setTagStyle(ts==='underline'||ts==='dot'?ts:'pill');setTagStyleReady(true);let td:string|null=null;try{td=localStorage.getItem(tagDotFillStorageKey);}catch{}setTagDotFill(parseTagDotFill(td));setTagDotFillReady(true);let sz:string|null=null;try{sz=localStorage.getItem(sizeSettingsStorageKey);}catch{}setSizes(parseSizeSettings(sz));setSizesReady(true);const media=matchMedia('(prefers-color-scheme: dark)'),onTheme=()=>setSystemDark(media.matches);onTheme();setThemeReady(true);media.addEventListener('change',onTheme);const refresh=()=>readArchive().then(a=>live&&setArchive(a)).catch(()=>{});window.addEventListener('focus',refresh);return()=>{live=false;media.removeEventListener('change',onTheme);window.removeEventListener('focus',refresh);};},[]);
 useEffect(()=>{if(themeReady)syncBrowserTheme(dark);},[dark,themeReady]);
 useEffect(()=>{if(tagStyleReady)document.documentElement.dataset.tagStyle=tagStyle;},[tagStyle,tagStyleReady]);
 useEffect(()=>{if(tagDotFillReady)document.documentElement.dataset.tagDotFill=String(tagDotFill);},[tagDotFill,tagDotFillReady]);
 useEffect(()=>{if(!sizesReady)return;const root=document.documentElement.style;root.setProperty('--bubble-font-size',`${sizes.bubbleFont}px`);root.setProperty('--bubble-pad-y',`${sizes.bubblePadY}px`);root.setProperty('--bubble-pad-x',`${sizes.bubblePadRight}px`);root.setProperty('--chip-pad-y',`${sizes.chipPadY}px`);},[sizes,sizesReady]);
 useEffect(()=>{if(screen!=='設定')return;const el=chipSampleRef.current;if(el)setChipSampleHeight(el.getBoundingClientRect().height);},[screen,sizes]);
 function chooseSizes(next:SizeSettings){setSizes(next);try{localStorage.setItem(sizeSettingsStorageKey,JSON.stringify(next));}catch{}}
 useEffect(()=>{if(!viewMenu)return;function outside(event:PointerEvent){if(!viewMenuRef.current?.contains(event.target as Node))setViewMenu(false);}document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[viewMenu]);
 function chooseTagStyle(next:'pill'|'underline'|'dot'){setTagStyle(next);setViewMenu(false);try{localStorage.setItem('sizuku-tag-style',next);}catch{}viewMenuTrigger.current?.focus();}
 function chooseTagDotFill(next:number){setTagDotFill(next);setViewMenu(false);try{localStorage.setItem(tagDotFillStorageKey,String(next));}catch{}viewMenuTrigger.current?.focus();}
 // カレンダー画面自身の設定（全体設定へは置かない）。実データとデモで別キー。
 const [calendarPrefs,setCalendarPrefs]=useState<CalendarPreferences>(()=>calendarPreferences(null));
 const calendarPrefsKey=demo?'sizuku-demo-calendar-prefs':'sizuku-calendar-prefs';
 useEffect(()=>{try{const raw=localStorage.getItem(calendarPrefsKey);setCalendarPrefs(calendarPreferences(raw?JSON.parse(raw):null));}catch{setCalendarPrefs(calendarPreferences(null));}},[calendarPrefsKey]);
 function chooseCalendarPrefs(next:CalendarPreferences){setCalendarPrefs(next);try{localStorage.setItem(calendarPrefsKey,JSON.stringify(next));}catch{}}
 const journalScroll=useJournalScroll(screen==='記録',`${ready}:${demo}:${selectedDay}`,data.records.length);
 const closeDialog=useCallback(()=>{setPicker(false);setDetails('');},[]);
 const pickerModal=useTagPickerModal(picker,closeDialog);
 const pickerOpen=useRef(picker);pickerOpen.current=picker;
 useLayoutEffect(()=>{if(!picker)journalScroll.current?.release();},[picker,journalScroll]);
 const openPicker=(button:HTMLButtonElement)=>{pickerModal.prepare(button);journalScroll.current?.hold();pickerComposingNow.current=false;setPickerComposing(false);setPicker(true);};
 useEffect(()=>{function esc(e:KeyboardEvent){if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&e.keyCode!==229&&!pickerOpen.current){setSidebar(false);setDetails('');}}window.addEventListener('keydown',esc);return()=>window.removeEventListener('keydown',esc);},[]);
 async function send(atOverride?:string|null){if(saving.current||!ready||demo)return false;saving.current=true;setBusy(true);setError('');try{const at=atOverride??new Date().toISOString(),entry={id:crypto.randomUUID(),at,rating,ratingExplicit:true,note:note.trim(),tags:chosen,quantities:Object.fromEntries(chosen.filter(t=>Object.hasOwn(quantities,t)).map(t=>[t,quantities[t]]))};setArchive(await addRecord(entry));setSyncRevision(n=>n+1);setNote('');setChosen([]);setQuantities({});setRating(3);setSelectedDay('');setFocusedRecord('');setNotice('この端末に保存しました');
 // 送信時エフェクト（本人の確定、2026-10-31。モック sizuku-35 の
 // C（線が伸びる）＋A風（点の周りの波紋）＋B（吹き出しのポップと
 // 評価色の鼓動）の複合）: 本体の送信とパネルの送信はどちらも
 // この send() を通るので、ここで発火させれば両経路で同じ効果が
 // 出る。発火は「いま送った記録の id」と再送用の nonce だけを持ち、
 // 形は CSS アニメーション側に寄せる（レール計測とスクロール追随
 // には触らない）。prefers-reduced-motion の端末では発火自体を
 // しない（記録の追加は通常どおり）。編集・読み込みでは発火しない。
 if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)setSendFx({id:entry.id,nonce:Date.now()});
 return true;
 }catch(e){setError((e as Error).message);return false;}finally{saving.current=false;setBusy(false);}}
 // エフェクトの寿命は約1.1秒。過ぎたら状態を落として、静止画として
 // 描かれている本来の線・点と完全に同じ見た目へ戻す。
 useEffect(()=>{if(!sendFx)return;const timer=setTimeout(()=>setSendFx(null),1600);return()=>clearTimeout(timer);},[sendFx]);
 // タグパネルは「＋」からのショートカット（本人の改修指定、2026-10-31）:
 // タグ選択・文章・送信までをパネルの中で完結させる。文章は本体の入力欄と
 // 同一の下書き（note）をパネル内の入力ボックスでも編集し、「閉じる」は
 // 下書き・選択・数量・体調を一切消さずに閉じるだけ（旧「リセット」は
 // 廃止）。「送信」は本体の送信と全く同じ send() を呼び、直後に閉じる
 // （send() は最初の await の前に下書きから記録を組み立てるため、続けて
 // 閉じてもその値で確定する）。送信可否も本体の送信ボタンと同一条件
 // （JournalComposer の canSend と同じ式）。空の下書きでも送れるのは
 // 本体と同じ現行仕様（評価だけの記録）で、パネル側だけ締めない。
 // 編集画面（JournalEditor）は TagPicker を共有するだけで、この
 // フッターと入力ボックスは持たない。編集の保存の意味は変えない。
 // 日時の指定（モック sizuku-37）もパネルだけの持ち物: 「よく使うタグ」
 // の見出し右端の時計アイコンから過去の日時を指定でき、パネルの送信
 // だけがその日時で記録する（本体の送信は常に現在時刻）。指定は下書き
 // と同じ扱いで「閉じる」では消えず、パネルの送信が成功したときに
 // だけ消費して時計アイコンだけの姿に戻る。
 const pickerCanSend=ready&&!busy&&!demo;
 function sendFromPicker(){if(!pickerCanSend)return;const at=pickerAt;void send(at).then(ok=>{if(ok)setPickerAt(null);});closeDialog();}
 const savePickerCatalog=async(c:Catalog)=>{
  if(demo){setDemoSession({day:today,archive:replaceCatalog(data,c)});return;}
  const next=await saveCatalog(c);setArchive(next);setSyncRevision(n=>n+1);
 };
 function navigate(next:Screen){setScreen(next);setSidebar(false);setPicker(false);setDetails('');setViewMenu(false);window.scrollTo({top:0,behavior:'instant'});}
 function goDay(day:string,focus=''){setSelectedDay(day);setFocusedRecord(focus);setVisibleLimit(100);navigate('記録');}
 function toggleDemo(){
  if(saving.current||busy)return;
  if(!demo){realDraft.current={note,chosen:[...chosen],quantities:{...quantities},rating,pickerAt};setNote('');setChosen([]);setQuantities({});setRating(3);setPickerAt(null);}
  else{const draft=realDraft.current;setNote(draft.note);setChosen([...draft.chosen]);setQuantities({...draft.quantities});setRating(draft.rating);setPickerAt(draft.pickerAt);}
  setPicker(false);setDemo(!demo);setDeviceToday(localTodayKey());setMonth((!demo?localTodayKey():todayKey()).slice(0,7));setSelectedDay('');setNotice(!demo?'デモ表示中。実際の記録は変更しません。':'自分の記録に戻りました');
 }
 const recent=useMemo(()=>Array.from({length:14},(_,i)=>shiftDay(today,i-13)),[today]);
 const changeMonth=(delta:number)=>{const d=new Date(`${month}-15T12:00:00+09:00`);d.setUTCMonth(d.getUTCMonth()+delta);setMonth(d.toISOString().slice(0,7));};
 const first=new Date(`${month}-01T12:00:00+09:00`).getUTCDay(),length=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
 // 相対評価の材料: 比較期間と比較対象の当月の日次スコア（丸めなし）を
 // 数え、パーセンタイルの物差しを作る。絶対評価のタイルは従来どおり
 // dailyRating の丸め値で引くので、相対は色の上乗せ分だけを担う。
 const calendarView=useMemo(()=>{
  const now=new Date();
  const samples=data.records.map(r=>({id:r.id,date:recordDay(r),recordedAt:r.at,score:recordRating(r)}));
  const windowDates=[...new Set([...comparisonDates(month,calendarPrefs.comparisonPeriod,now),...Array.from({length},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`)])];
  const scores=windowDates.map(date=>automaticDayScore(date,samples,now,calendarPrefs.halfLifeHours,calendarPrefs.badRecordWeight,demo));
  return {byDate:new Map(scores.map(s=>[s.date,s])),scale:relativeScale(scores,calendarPrefs.mode)};
 },[data,month,length,calendarPrefs,demo]);
 const comparisonLabel=COMPARISON_PERIODS.find(p=>p.id===calendarPrefs.comparisonPeriod)?.label??'';
 const allVisible=useMemo(()=>(selectedDay?(byDay.get(selectedDay)??[]):data.records).slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)),[selectedDay,byDay,data]);
 // 表示リストの同一性を安定させる: JournalTimeline の計測（レイアウト効果での
 // 同期計測と ResizeObserver の張り替え）が、無関係な再描画（入力のたび等）で
 // 走らないようにするため。並びの内容が変わったときだけ新しい配列になる。
 const visible=useMemo(()=>visibleRecordWindow(allVisible,visibleLimit,focusedRecord),[allVisible,visibleLimit,focusedRecord]);
 // 表示順: 日も日の中も古い順（昇順）。画面を下へ読むほど時間が進み、
 // 一番下が最新になる（PR #104 以前の並び。保存側の順序・窓の取り方は不変）。
 const displayVisible=visible;
 // 送信エフェクトの段階の重ね方は、前の記録との接続で決まる: 線が
 // ある送信では、線が伸び切る約0.5秒に合わせて点灯・波紋・吹き出し
 // の鼓動を後段に寄せる（'line'）。線が無い送信では、ポップの直後
 // に短くずらして同じ山を作る（'noline'）。判定はレール側と同じ
 // timelineConnection を表示リストの隣接で引く。
 const sendFxKind=useMemo(():('line'|'noline'|undefined)=>{
  if(!sendFx)return undefined;
  const index=displayVisible.findIndex(r=>r.id===sendFx.id);
  if(index<0)return undefined;
  return index>0&&timelineConnection(displayVisible[index-1],displayVisible[index],recordDay)?'line':'noline';
 },[sendFx,displayVisible,demo]);
 // 日カードの単位: 表示リストで連続する同じ日を1グループに束ねるだけ
 // （並び・窓の取り方は displayVisible のまま変えない）。記録どうしの
 // 経過時間（比例余白）は従来どおり表示リスト全体の隣接で計算する。
 const dayGroups=useMemo(()=>{
  const groups:{day:string;items:{record:RecordItem;gapStyle?:React.CSSProperties}[]}[]=[];
  displayVisible.forEach((r,i)=>{
   const prev=i?displayVisible[i-1]:undefined;
   const elapsed=prev&&recordDay(prev)===recordDay(r)?Date.parse(r.at)-Date.parse(prev.at):NaN;
   const gapStyle=Number.isFinite(elapsed)&&elapsed>=0?{'--entry-pad-top':`${entryGapPx(elapsed)-8}px`} as React.CSSProperties:undefined;
   const day=recordDay(r),group=groups[groups.length-1];
   if(group&&group.day===day)group.items.push({record:r,gapStyle});
   else groups.push({day,items:[{record:r,gapStyle}]});
  });
  return groups;
 },[displayVisible,demo]);
 function sidebarDay(day:string){const rows=rowsFor(day),score=dailyRating(rows,day,new Date(),demo),title=dayTitle(rows,day,demo),preview=title===day?'体調の記録':title.startsWith(day+' · ')?title.slice(day.length+3):title;return <button className="sidebar-day" key={day} aria-label={`${day} ${preview}`} onClick={()=>goDay(day)}><span className="sidebar-date" style={score?{'--day-rating':colors[score-1]} as React.CSSProperties:undefined}>{dayLabel(day)}</span><strong>{preview}</strong></button>;}
 return <div className="app" style={{'--rating':colors[rating-1],'--rating-text':'#242824'} as React.CSSProperties}>
 <header inert={sidebar||picker||!!details}><button ref={menuTrigger} className="icon" aria-label="メニューを開く" aria-expanded={sidebar} onClick={()=>setSidebar(true)}><Menu size={19} strokeWidth={1.6} aria-hidden="true"/></button><h1>{screen}</h1>{screen==='記録'&&<div className="view-menu-wrap" ref={viewMenuRef} onKeyDown={event=>{if(event.key==='Escape'&&viewMenu){setViewMenu(false);viewMenuTrigger.current?.focus();}}}><button ref={viewMenuTrigger} type="button" className="icon" aria-label="表示設定" aria-haspopup="menu" aria-expanded={viewMenu} onClick={()=>setViewMenu(!viewMenu)}><MoreVertical size={19} strokeWidth={1.6} aria-hidden="true"/></button>{viewMenu&&<div className="view-menu" role="menu" aria-label="記録の表示設定"><p className="view-menu-title">記録のタグ表示</p>{(['pill','underline','dot'] as const).map(mode=><button key={mode} type="button" role="menuitemradio" aria-checked={tagStyle===mode} className="view-menu-item" onClick={()=>chooseTagStyle(mode)}>{tagStyle===mode?<Check size={15} aria-hidden="true"/>:<span className="view-menu-check" aria-hidden="true"/>}{mode==='pill'?'ピル型':mode==='dot'?'ドット型':'アンダーライン型'}</button>)}<p className="view-menu-title">ドット型のタグ色倍率</p>{tagDotFillOptions.map(option=><button key={option.value} type="button" role="menuitemradio" aria-checked={tagDotFill===option.value} className="view-menu-item" onClick={()=>chooseTagDotFill(option.value)}>{tagDotFill===option.value?<Check size={15} aria-hidden="true"/>:<span className="view-menu-check" aria-hidden="true"/>}{option.label}</button>)}</div>}</div>}</header>
 {demo&&<div className="demo-banner">デモ · 架空データ · 730日間・{data.records.length}件 <button onClick={toggleDemo} disabled={busy}>自分の記録へ</button></div>}
 {error&&<div role="alert" className="error">{error}</div>}
 {notice&&<div role="status" className="notice">{notice}</div>}
 <main className={screen==='記録'?'journal-main':undefined} inert={sidebar||picker||!!details}>
 {screen==='記録'&&<section className="chat" ref={timelineRef}><JournalTimeline records={displayVisible} container={timelineRef} dayOf={recordDay} fx={sendFx?{toId:sendFx.id,nonce:sendFx.nonce}:null}/>
 {returnToSearch&&<button className="search-back" onClick={()=>{setReturnToSearch(false);navigate('検索');}}>‹ 検索結果に戻る</button>}
 {selectedDay&&<button className="pill" onClick={()=>{setSelectedDay('');setFocusedRecord('');}}>{selectedDay} ×</button>}
 {ready&&!visible.length&&<div className="welcome"><img className="drop" src={brandIconLargeDataUrl} alt="" aria-hidden="true"/><h2>今日のあなたを、ひとしずく。</h2><p>ひとことでも、タグだけでも。</p></div>}
 {allVisible.length>visibleLimit&&<button className="pill" onClick={()=>setVisibleLimit(n=>n+100)}>{focusedRecord?'前後の記録':'以前の記録'}を100件表示（残り{allVisible.length-visibleLimit}件）</button>}
 {dayGroups.map((group,gi)=>{const bands=dayBands(group.day,gi===0,gi?dayGroups[gi-1].day:undefined);return <section className={`day-section${bands.showYear||bands.showMonth?' has-bands':''}`} key={group.day} data-day={group.day}>{bands.node}<div className="day-card-wrap"><div className="day-card" aria-hidden="true"/>{dayHeading(group.day,rowsFor(group.day).length)}{group.items.map(({record:r,gapStyle})=><div className="entry-wrap" key={r.id} style={gapStyle}><JournalEntry record={r} catalog={catalog} local={demo} dark={dark} bubbleColors={bubbleColors} colors={colors} fx={sendFxKind&&sendFx?.id===r.id?sendFxKind:undefined} onEdit={!demo&&!busy?()=>setEditingRecord(r):undefined}/></div>)}</div></section>;})}
 <div ref={tail} className="journal-tail"/>
 </section>}
 {screen==='カレンダー'&&<section className="calendar-screen"><div className="month-heading"><h2>{month.slice(0,4)}年 {Number(month.slice(5))}月</h2><div><button className="icon" aria-label="前の月" onClick={()=>changeMonth(-1)}>‹</button><button className="icon" aria-label="次の月" onClick={()=>changeMonth(1)}>›</button></div></div>
 <label className="calendar-tag-filter">カレンダーのタグ<select aria-label="カレンダーのタグを選択" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">すべて</option>{tags.map(t=><option key={t}>{t}</option>)}</select></label>
 <details className="calendar-settings"><summary>カレンダーの設定</summary><div className="calendar-settings-body">
 <label>色づけ<select aria-label="カレンダーの色づけ" value={calendarPrefs.colorMode} onChange={e=>chooseCalendarPrefs({...calendarPrefs,colorMode:e.target.value as CalendarPreferences['colorMode']})}><option value="relative">相対評価（期間内の順位）</option><option value="absolute">絶対評価（5段階）</option></select></label>
 <label>比較期間<select aria-label="カレンダーの比較期間" value={calendarPrefs.comparisonPeriod} onChange={e=>chooseCalendarPrefs({...calendarPrefs,comparisonPeriod:e.target.value as CalendarPreferences['comparisonPeriod']})}>{COMPARISON_PERIODS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
 <label>色の感度<select aria-label="カレンダーの色の感度" value={String(calendarPrefs.colorSensitivity)} onChange={e=>chooseCalendarPrefs({...calendarPrefs,colorSensitivity:Number(e.target.value)})}><option value="0.5">弱い</option><option value="1">ふつう</option><option value="2">強い</option></select></label>
 <p className="calendar-settings-note">相対評価では、比較期間の中でのその日の順位（パーセンタイル）で色を付けます。同じ評価の日は同じ色になります。感度は相対評価の色の濃さの効き方です。この設定はカレンダー画面だけのものです。</p>
 </div></details>
 <div className="weekdays">{'日月火水木金土'.split('').map(d=><span key={d}>{d}</span>)}</div><div className="calendar-grid">{Array.from({length:first},(_,i)=><span key={'blank'+i}/>)}{Array.from({length},(_,i)=>{const day=`${month}-${String(i+1).padStart(2,'0')}`,rows=rowsFor(day),score=dailyRating(rowsFor(day),day,new Date(),demo),count=rows.filter(r=>r.tags.includes(filter)).length,active=filter===''?rows.length>0:count>0,dayScore=calendarView.byDate.get(day),relative=calendarPrefs.colorMode==='relative'&&dayScore?relativeColor(dayScore,calendarPrefs.mode,calendarView.scale,calendarPrefs.colorSensitivity):null,percentile=calendarPrefs.colorMode==='relative'&&dayScore?relativePercentile(dayScore,calendarPrefs.mode,calendarView.scale):null,rankText=percentile===null?'':percentile>=0.5?`・${comparisonLabel}の記録日の中で上位${Math.max(1,Math.round((1-percentile)*100))}%`:`・${comparisonLabel}の記録日の中で下位${Math.max(1,Math.round(percentile*100))}%`;return <button key={day} className={`calendar-day ${day===today?'today':''} ${day>today?'future':''}`} onClick={()=>goDay(day)} aria-label={`${day} ${rows.length}件${rankText}`} title={rankText?`${day}${rankText}`:undefined}><span className={active&&score?'day-tile':''} style={active&&score?{background:relative??bubbleColors[score-1],color:'#242824'}:{}}>{i+1}{count>0&&filter!==''&&<small className="badge">×{count}</small>}{!active&&score&&<i style={{background:colors[score-1]}}/>}</span></button>;})}</div>
 <div className="chart-card"><div className="section-heading"><h3>直近14日</h3><span className="muted">{recent[0].slice(5).replace('-','/')} – {today.slice(5).replace('-','/')}</span></div><div className="section-heading small"><span>その日の評価の範囲</span><span className="legend">{colors.map((c,i)=><span key={c}><i style={{background:c}}/>{i+1}</span>)}</span></div>
 <RatingRangeChart days={recent} rowsFor={rowsFor} colors={colors}/>
 </div>
 <TagCharts charts={tagCharts.charts} onChange={tagCharts.change} ready={tagCharts.ready} error={tagCharts.error} tags={tags} catalog={catalog} days={recent} rowsFor={rowsFor}/>

 </section>}
 {screen==='統計'&&<Statistics archive={data} demo={demo} colors={colors}/>}
 {screen==='設定'&&<section className="settings"><h2>あなたのしずく</h2><h3>テーマ</h3><div className="theme-options" role="group" aria-label="明暗のテーマ">{themes.map(t=><button key={t.value} aria-pressed={theme===t.value} onClick={()=>{try{localStorage.setItem('sizuku-theme',t.value);}catch{}setTheme(t.value);}}>{t.label}</button>)}</div><p>体調の5段階の色は、バーと吹き出しに合わせた濃さで表示します。</p><div className="appearance-swatches" aria-label="体調5段階の配色">{bubbleColors.map((c,i)=><span key={i} style={{background:c}}>{i+1}</span>)}</div><h3>ドット型のタグ色倍率</h3><div className="theme-options" role="group" aria-label="ドット型のタグ色倍率">{tagDotFillOptions.map(option=><button key={option.value} aria-pressed={tagDotFill===option.value} onClick={()=>chooseTagDotFill(option.value)}>{option.label}</button>)}</div><p>ドット型表示では、タグの基本色にこの倍率をかけて白と混ぜます。原色は薄めず、基本色そのままです。</p><h3>大きさ</h3><div className="size-group"><div className="size-sample" aria-hidden="true"><div className="size-sample-row"><div className="size-sample-bubble" style={{backgroundColor:bubbleColors[3],backgroundImage:dark?undefined:`linear-gradient(180deg, color-mix(in srgb, ${bubbleColors[3]} 86%, #ffffff), ${bubbleColors[3]})`,fontSize:sizes.bubbleFont,padding:`${sizes.bubblePadY}px ${sizes.bubblePadRight}px ${sizes.bubblePadY}px ${sizes.bubblePadRight+3}px`}}><p>買い物は近所で済ませた。</p></div></div><div className="size-sample-row"><div className="size-sample-bubble" style={{backgroundColor:bubbleColors[4],backgroundImage:dark?undefined:`linear-gradient(180deg, color-mix(in srgb, ${bubbleColors[4]} 86%, #ffffff), ${bubbleColors[4]})`,fontSize:sizes.bubbleFont,padding:`${sizes.bubblePadY}px ${sizes.bubblePadRight}px ${sizes.bubblePadY}px ${sizes.bubblePadRight+3}px`}}><p>午前の受診は思ったより早く終わったので、そのまま図書館に寄って、予約していた本を受け取ってきた。帰りに薬局にも寄れたので助かった。</p></div></div></div><div className="size-ctl"><label htmlFor="size-bubble-font">吹き出しの文字</label><input id="size-bubble-font" className="size-slider" type="range" min={14} max={20} step={0.1} value={sizes.bubbleFont} aria-label="吹き出しの文字の大きさ" onChange={e=>chooseSizes({...sizes,bubbleFont:Number(e.target.value)})}/><p className="size-readout">フォント <b>{sizes.bubbleFont.toFixed(1)}px</b></p></div><div className="size-ctl"><label htmlFor="size-bubble-pad-y">吹き出しの余白（上下）</label><input id="size-bubble-pad-y" className="size-slider" type="range" min={0} max={12} step={0.05} value={sizes.bubblePadY} aria-label="吹き出しの余白（上下）" onChange={e=>chooseSizes({...sizes,bubblePadY:Number(e.target.value)})}/><p className="size-readout">上下 <b>{fmtSizePx(sizes.bubblePadY)}px</b>（上と下に同じ値）</p></div><div className="size-ctl"><label htmlFor="size-bubble-pad-x">吹き出しの余白（左右）</label><input id="size-bubble-pad-x" className="size-slider" type="range" min={1} max={10} step={0.1} value={sizes.bubblePadRight} aria-label="吹き出しの余白（左右）" onChange={e=>chooseSizes({...sizes,bubblePadRight:Number(e.target.value)})}/><p className="size-readout">右 <b>{sizes.bubblePadRight.toFixed(1)}px</b> ／ 左 <b>{(sizes.bubblePadRight+3).toFixed(1)}px</b>（左は常に右＋3px）</p></div></div><div className="size-group"><div className="size-sample" aria-hidden="true"><div className="size-sample-tags">{sizeSampleChips.map((chip,i)=><span key={chip.label} ref={i===0?chipSampleRef:undefined} className="size-sample-chip" style={{padding:`${sizes.chipPadY}px 7px ${sizes.chipPadY}px 9px`}}><span className="size-chip-dot" style={{background:chip.dot}}/><span>{chip.label}</span>{chip.quantity?<b>×{chip.quantity}</b>:null}<span className="size-chip-cap" style={{background:chip.cap,margin:`${-sizes.chipPadY}px -7px ${-sizes.chipPadY}px 2px`}}/></span>)}</div></div><div className="size-ctl"><label htmlFor="size-chip-pad-y">タグの高さ</label><input id="size-chip-pad-y" className="size-slider" type="range" min={1} max={5} step={0.1} value={sizes.chipPadY} aria-label="タグの高さ（上下パディング）" onChange={e=>chooseSizes({...sizes,chipPadY:Number(e.target.value)})}/><p className="size-readout">上下パディング <b>{sizes.chipPadY.toFixed(1)}px</b> ／ チップの高さ（見本での実測） <b>{chipSampleHeight===null?'—':`${chipSampleHeight.toFixed(2)}px`}</b></p></div></div><button type="button" className="size-reset" onClick={()=>chooseSizes({...defaultSizeSettings})}>既定に戻す</button><p>吹き出しの文字と余白は、それぞれ別々に調整できます。左右の余白は、左が常に右より 3px 大きくなります。タグの高さは、上下のパディングで調整します。大きさはこの端末にだけ保存されます。</p><p>記録はこのブラウザーに保存されます。非公開リポジトリへ自動同期します。</p>{demo&&<button className="setting-row" onClick={toggleDemo} disabled={busy}>自分の記録へ戻る <span>›</span></button>}<button className="setting-row" onClick={()=>{const blob=new Blob([JSON.stringify(archive,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`sizuku-${today}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>自分の記録を書き出す <span>↓</span></button><button className="setting-row" disabled={demo||!ready||busy} onClick={()=>file.current?.click()}>sizukuバックアップを追加読み込み <span>↑</span></button><input ref={file} type="file" accept="application/json,.json" hidden onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>16*1024*1024)throw Error('16MB以下のファイルを選んでください。');setArchive(await importArchive(JSON.parse(await f.text())));setSyncRevision(n=>n+1);setNotice('重複を除いて追加しました。');}catch(e){setError((e as Error).message);}finally{if(file.current)file.current.value='';}}}/></section>}
 {screen==='タグ'&&<section className="tags-screen"><TagManager catalog={catalog} disabled={demo||!ready||busy} onSave={async(c,rename)=>{setBusy(true);try{const next=await saveCatalog(c,rename);setArchive(next);setSyncRevision(n=>n+1);if(rename){setChosen(chosen.map(t=>t===rename.from?rename.to:t));setQuantities(q=>Object.fromEntries(Object.entries(q).map(([t,v])=>[t===rename.from?rename.to:t,v])));if(filter===rename.from)setFilter(rename.to);tagCharts.rename(rename.from,rename.to);}setNotice('タグ設定を保存しました');}finally{setBusy(false);}}}/></section>}
 {screen==='検索'&&<JournalSearch records={data.records} catalog={catalog} usage={usage} query={query} onQuery={setQuery} tag={searchTag} onTag={setSearchTag} local={demo} colors={colors} onOpen={r=>{setReturnToSearch(true);goDay(recordDay(r),r.id);requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector(`[data-record-id="${r.id}"]`)?.scrollIntoView({block:'center',behavior:'instant'})));}}/>}
 <RepositorySync visible={screen==='設定'} demo={demo} ready={ready} revision={syncRevision} onArchive={setArchive} onStatus={setSyncMessage}/>
 </main>
 {screen==='記録'&&<div inert={sidebar||picker||!!details}><JournalComposer note={note} onNote={setNote} chosen={chosen} onChosen={setChosen} quantities={quantities} onQuantities={setQuantities} catalog={catalog} rating={rating} onRating={setRating} colors={colors} bubbleColors={bubbleColors} onSend={()=>void send()} onPicker={openPicker} disabled={!ready||busy} canSend={ready&&!busy&&!demo} demo={demo} status={syncMessage}/></div>}
 {sidebarPresent&&<div ref={drawer} className={`sidebar-layer ${sidebar?'is-open':'is-closing'}`} inert={!sidebar} aria-hidden={!sidebar} role="dialog" aria-modal="true" aria-label="メニュー" onKeyDown={e=>{if(e.key!=='Tab')return;const items=[...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),summary')].filter(el=>el.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}><button className="scrim" aria-label="メニューを閉じる" onClick={()=>{setSidebar(false);menuTrigger.current?.focus();}}/><aside className="sidebar"><div className="sidebar-top"><strong><img className="brand-mark" src={sidebarIconDataUrl} alt="" aria-hidden="true"/>しずく</strong><button className="icon" aria-label="閉じる" onClick={()=>{setSidebar(false);menuTrigger.current?.focus();}}>×</button></div><nav aria-label="画面の切り替え"><div className="sidebar-nav-links">{navigation.filter(item=>item.label!=='設定').map(({label,Icon})=><button className={screen===label?'active':''} aria-current={screen===label?'page':undefined} key={label} onClick={()=>navigate(label)}><Icon size={18} aria-hidden="true"/>{label}</button>)}</div><div className="sidebar-records">{sidebarGroups(days,today).map(month=><section className="sidebar-month" key={month.key}>{month.current?<><h4>{month.label}</h4>{month.groups.map(group=><details className="sidebar-period" key={group.key} open><summary>{group.label}</summary>{group.days.map(sidebarDay)}</details>)}</>:<details className="sidebar-period" open><summary>{month.label}</summary>{month.days.map(sidebarDay)}</details>}</section>)}</div><div className="sidebar-footer"><button className="sidebar-settings" aria-label="設定" title="設定" onClick={()=>navigate('設定')}><Settings size={20} strokeWidth={1.7} aria-hidden="true"/></button></div></nav></aside></div>}
 {(picker||pickerPresent||details)&&<div ref={picker?pickerModal.layer:undefined} className={picker||pickerPresent?`modal-layer tag-picker-layer ${picker?'is-open':'is-closing'}`:'modal-layer'} inert={pickerPresent&&!picker} aria-hidden={pickerPresent&&!picker} onClick={e=>{if(e.target===e.currentTarget)closeDialog();}}><section ref={picker?pickerModal.sheet:undefined} className={picker||pickerPresent?`sheet tag-picker-sheet ${pickerModal.settling?'is-settling':''}`:'sheet'} style={picker?pickerModal.style:undefined} role="dialog" aria-modal="true" aria-label={picker||pickerPresent?'タグを選択':'タグの詳細'} tabIndex={-1} onKeyDown={picker?pickerModal.onKeyDown:undefined} onCompositionStart={picker?pickerModal.onCompositionStart:undefined} onCompositionEnd={picker?pickerModal.onCompositionEnd:undefined} onFocusCapture={picker?pickerModal.onFocusCapture:undefined} onClick={e=>e.stopPropagation()}>{!(picker||pickerPresent)&&<div className="section-heading"><h2>{details}</h2><button className="icon" aria-label="閉じる" onClick={closeDialog}>×</button></div>}{(picker||pickerPresent)?<><TagPicker catalog={catalog} usage={usage} chosen={chosen} quantities={quantities} onChosen={setChosen} onQuantities={setQuantities} disabled={busy} onSaveCatalog={!ready?undefined:savePickerCatalog} ratingControl={<SheetRatingSelect rating={rating} onRating={setRating} colors={colors} disabled={busy}/>} headingAction={<PanelDatetime value={pickerAt} onChange={setPickerAt} disabled={busy}/>}/><div className="tag-picker-note">{pickerSuggestions.length>0&&<div className="composer-suggestions" role="group" aria-label="入力に一致するタグ" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPickerSuggestionDismissed(true);pickerNoteInput.current?.focus({preventScroll:true});}}}><span className="suggestion-caption">一致するタグ</span>{pickerSuggestions.map(tag=>{const quantity=pickerCandidateQuantity(tag.name);return <div className="suggestion-option" key={tag.name}><button type="button" aria-label={`${tag.name}を追加`} onPointerDown={e=>rememberPickerSuggestion(e,tag,quantity,0)} onPointerCancel={()=>{pickerPointerSuggestion.current=null;}} onClick={e=>activatePickerSuggestion(tag,quantity,0,e.detail)}><TagMark catalog={catalog} name={tag.name}/></button><button type="button" aria-label={`${tag.name}の候補数量を1減らす`} disabled={quantity<=1} onPointerDown={e=>rememberPickerSuggestion(e,tag,quantity,-1)} onPointerCancel={()=>{pickerPointerSuggestion.current=null;}} onClick={e=>activatePickerSuggestion(tag,quantity,-1,e.detail)}>−</button><output aria-label={`${tag.name}の候補数量`} aria-live="polite">{quantity}</output><button type="button" aria-label={`${tag.name}の候補数量を1増やす`} disabled={quantity>=1000000} onPointerDown={e=>rememberPickerSuggestion(e,tag,quantity,1)} onPointerCancel={()=>{pickerPointerSuggestion.current=null;}} onClick={e=>activatePickerSuggestion(tag,quantity,1,e.detail)}>＋</button></div>;})}<button type="button" className="suggestion-dismiss" aria-label="タグ候補を閉じる" onClick={()=>{setPickerSuggestionDismissed(true);pickerNoteInput.current?.focus({preventScroll:true});}}>×</button></div>}<textarea ref={pickerNoteInput} aria-label="記録するひとこと" placeholder="ひとことを記録" rows={2} maxLength={4000} value={note} disabled={busy||!ready} onCompositionStart={()=>{pickerComposingNow.current=true;pickerPointerSuggestion.current=null;setPickerComposing(true);}} onCompositionEnd={()=>{pickerComposingNow.current=false;setPickerComposing(false);}} onChange={e=>{setPickerSuggestionDraft({source:e.target.value,quantities:{}});setNote(e.target.value);setPickerSuggestionDismissed(false);}} onKeyDown={e=>{if(e.key==='Escape'&&!pickerComposingNow.current&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&pickerSuggestions.length){e.preventDefault();e.stopPropagation();setPickerSuggestionDismissed(true);return;}if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229&&pickerCanSend){e.preventDefault();sendFromPicker();}}}/></div><div className="tag-picker-actions"><button type="button" className="pill tag-picker-close" onClick={closeDialog}>閉じる</button><button type="button" className="pill tag-picker-send" disabled={!pickerCanSend} onClick={sendFromPicker}>送信</button></div></>:<><p>{tagValue(data.records,details,'entries')}回の記録 · 数量合計 {formatTagChartValue(tagValue(data.records,details,'quantity'))}</p><p>{demo?'回数は架空データ全730日分の実集計です。効果・関連のスコアではありません。':'調整モデルは未実装のため、関連スコアはまだ算出していません。'}</p><p className="footnote">体調が悪いから薬を使う場合など、理由と結果の順序を区別します。記録上の関連は因果効果や治療判断ではありません。</p></>}</section></div>}
 {editingRecord&&<JournalEditor record={editingRecord} catalog={catalog} usage={usage} colors={colors} onSaveCatalog={!ready?undefined:savePickerCatalog} onClose={()=>setEditingRecord(null)} onDelete={async()=>{setArchive(await deleteRecord(editingRecord));setSyncRevision(n=>n+1);setEditingRecord(null);setNotice('記録を削除しました');}} onSave={async next=>{try{setArchive(await updateRecord(editingRecord,next));setSyncRevision(n=>n+1);setEditingRecord(null);setNotice('記録の変更を保存しました');}catch(e){setArchive(await readArchive());throw e;}}}/>}
 </div>;
}

