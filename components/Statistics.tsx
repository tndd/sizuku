'use client';
import {useEffect,useMemo,useState} from 'react';
import type {Archive} from '../lib/model';
import {catalogFor} from '../lib/model';
import {lightRatingColors} from '../lib/appearance';
import {analyzeTagAssociations} from '../lib/statistics/association';
import {describeRecords, type RatingSummary} from '../lib/statistics/descriptive';
import {analyzeFutureImpact,type ComboFutureImpact,type SingleFutureImpact} from '../lib/statistics/future-impact';
import {formatTagChartValue,tagColorForTag,NEUTRALIZED_ACCENT} from '../lib/tag-charts';
import {tagColorless} from '../lib/tags';
import {TagMark} from './TagControls';
const reasons:Record<string,string>={
 calendar_span_too_large:'記録期間が長すぎます。日付を確認してください',no_records:'記録がありません',no_tag_records:'このタグの記録がありません',
 state_responsive_requires_pre_event_and_confirmed_comparator:'状態を受けて使うタグは、使用前の状態と比較条件を確認できるまで評価しません',
 no_comparable_unrecorded:'タグ未記録の比較日がありません',inseparable_cotags:'同時に記録された別タグと区別できません',outcome_missing:'評価が記録されていません',baseline_unconfirmed:'前日の評価を確認できません',no_overlap:'似た条件の比較日がありません',sparse_comparable_days:'比較可能な日数・期間が不足しています',bootstrap_unstable:'推定幅が安定しません',unstable_over_time:'期間の前半と後半で不安定です',limited_overlap_coverage:'比較できる日の割合が低い状態です',interval_crosses_zero:'推定幅が差ゼロを含みます',degenerate_bootstrap_interval:'推定幅を十分に評価できません'};
const number=(n:number)=>`${n>0?'+':''}${n.toFixed(1)}`;
const sdText=(n:number)=>`${number(n).replace('-','−')} SD`;
const fxNumber=(n:number)=>{const r=Math.round(n*10)/10;return r===0?'0.0':`${r>0?'+':''}${r.toFixed(1)}`.replace('-','−');};
const fxMean=(n:number|null)=>n===null?'記録なし':(Math.round(n*10)/10).toFixed(1);
const shareText=(value:RatingSummary)=>value.highShare===null?'記録なし':(value.highShare*100).toLocaleString('ja-JP',{maximumSignificantDigits:3})+'%';
const periodText=(first:string|null,last:string|null)=>{
 if(!first||!last)return '記録なし';
 const part=(d:string)=>{const [y,m,day]=d.split('-');return {y,m:Number(m),day:Number(day)};};
 const a=part(first),b=part(last);
 return a.y===b.y?`${a.m}/${a.day} – ${b.m}/${b.day}`:`${a.y}/${a.m}/${a.day} – ${b.y}/${b.m}/${b.day}`;
};
export default function Statistics({archive,demo,colors=lightRatingColors}:{archive:Archive;demo:boolean;colors?:string[]}){
 const [order,setOrder]=useState('tags');
 const [tab,setTab]=useState<'overview'|'single'|'combo'>('overview');
 // Statistics-screen-only setting (never the global settings): the trailing
 // window whose spread anchors every standardized (SD) value on this screen.
 // Decided 2026-11-04: standardization is mandatory, 90 days by default.
 const settingsKey=demo?'sizuku-demo-statistics-settings':'sizuku-statistics-settings';
 const [windowDays,setWindowDays]=useState<number|null>(90);
 useEffect(()=>{try{const raw=localStorage.getItem(settingsKey);if(raw){const parsed=JSON.parse(raw) as {windowDays?:unknown};setWindowDays(parsed.windowDays===null?null:90);}}catch{}},[settingsKey]);
 const chooseWindow=(next:number|null)=>{setWindowDays(next);try{localStorage.setItem(settingsKey,JSON.stringify({windowDays:next}));}catch{}};
 const windowLabel=windowDays===null?'全期間':`直近${windowDays}日`;
 const timeZone=demo?Intl.DateTimeFormat().resolvedOptions().timeZone:'Asia/Tokyo';
 const catalog=useMemo(()=>catalogFor(archive),[archive]);
 const analysis=useMemo(()=>{
  try{return {description:describeRecords(archive.records,archive.tags,timeZone,{referenceWindowDays:windowDays??undefined}),results:analyzeTagAssociations(archive.records,archive.tags,{timeZone,referenceWindowDays:windowDays??undefined,stateResponsiveTags:['服薬',...archive.catalog?.tags.filter(t=>t.unit==='錠').map(t=>t.name)??[]]}),future:analyzeFutureImpact(archive.records,archive.tags,{timeZone,local:demo}),error:null};}
  catch{return {description:null,results:[],future:{baseline:null,singles:[],combos:[],chains:[]},error:'統計を計算できませんでした。記録の形式や重複を確認してください。保存済みの記録は変更していません。'};}
 },[archive,timeZone,windowDays]);
 if(analysis.error||!analysis.description)return <section className="statistics"><h2>記録の統計</h2><p role="alert">{analysis.error}</p></section>;
 const {description,results,future}=analysis;
 if(!archive.records.length)return <section className="statistics empty-analysis"><h2>タグと体調の関連</h2><p>まだ記録がありません。前日の体調と比較できる日があると、記録上の関連を計算します。</p></section>;
 const info=results[0]?.diagnostics;
 const metric=(value:number|null,digits=1)=>value===null?'記録なし':value.toFixed(digits);
 const dist=(bins:number[],label:string)=><div className="stat-dist" role="img" aria-label={`${label}：${bins.map((n,i)=>`${i+1}：${n}件`).join(' / ')}`}>{bins.map((n,i)=><div className="stat-dist-row" key={i}><span className="stat-dist-label">{i+1}</span><span className="stat-dist-track"><span className="stat-dist-bar" style={{width:`${n/Math.max(...bins,1)*100}%`,background:colors[i]}}/></span><span className="stat-dist-count">{n}件</span></div>)}</div>;
 const bdExtra=(summary:RatingSummary,deviation:number|null)=><>
  {deviation!==null&&<div className="stat-bd-s">{windowLabel}の平均から {sdText(deviation)}</div>}
  {summary.explicitCount>0?<div className="stat-bd-s">明示した評価のみ 平均 {metric(summary.explicitMean)}（{summary.explicitCount}件）</div>:<div className="stat-bd-s">明示した評価なし</div>}
 </>;
 const displayed=[...results].sort((a,b)=>order==='days'?b.diagnostics.tagDays-a.diagnostics.tagDays:order==='estimate'?(b.estimatePp??-Infinity)-(a.estimatePp??-Infinity):0);
 // Tag rows are ordered by how many records carry the tag, most first
 // (stable sort: ties keep the catalogue order). The same list is shown in
 // the overview tab and in the single-tag department.
 const sortedTags=[...description.tags].sort((a,b)=>b.present.count-a.present.count);
 const tagList=<>{description.tags.length===0&&<p>比較するタグがありません。記録はそのまま保存されています。</p>}
 {sortedTags.map(row=><details className="stat-tag-row" key={row.tag} data-descriptive-tag={row.tag}><summary><TagMark catalog={catalog} name={row.tag}/><span className="stat-tag-nums"><span className="stat-tag-n1">{formatTagChartValue(row.quantity)}</span><span className="stat-tag-n2">数量合計 ・ {row.present.count}件</span></span></summary>
 <div className="stat-breakdown">
  <div className="stat-bd"><div className="stat-bd-k">タグあり（{row.present.count}件）</div><div className="stat-bd-v">平均 {metric(row.present.mean)}{row.present.count>0&&<small> ／ {row.recordedDays}日</small>}</div><div className="stat-bd-s">評価4・5 {shareText(row.present)}</div>{bdExtra(row.present,row.presentDeviationSd)}</div>
  <div className="stat-bd"><div className="stat-bd-k">タグなし（{row.absent.count}件）</div><div className="stat-bd-v">平均 {metric(row.absent.mean)}</div><div className="stat-bd-s">評価4・5 {shareText(row.absent)}</div>{bdExtra(row.absent,row.absentDeviationSd)}</div>
 </div>
 {(!row.present.count||!row.absent.count)&&<p className="stat-side-note">片側の記録がないため比較できません。存在する側の記録だけを表示しています。</p>}
 {row.present.count>0&&<div className="stat-mini"><p className="stat-mini-title">タグありの評価分布</p>{dist(row.present.bins,'タグありの評価分布')}</div>}
 </details>)}</>;
 const fxSingles=future.singles.filter(r=>r.tier!=='insufficient');
 const fxSingleShort=future.singles.filter(r=>r.tier==='insufficient'&&r.days>=1);
 const fxRankedSingles=fxSingles.filter(r=>r.tier==='ranked');
 const fxCombos=future.combos.filter(r=>r.tier!=='insufficient');
 const fxComboShort=future.combos.filter(r=>r.tier==='insufficient'&&r.days>=1);
 const fxRankedCombos=fxCombos.filter(r=>r.tier==='ranked');
 const fxBar=(impact:number)=>{const width=Math.min(Math.abs(impact),1)*50;return <span className="fx-chart" aria-hidden="true"><span className="fx-track"/><i className="fx-zero"/><i className={`fx-bar ${impact>=0?'plus':'minus'}`} style={impact>=0?{left:'50%',width:`${width}%`}:{left:`${50-width}%`,width:`${width}%`}}/></span>;};
 const fxDetail=(nextDayMean:number|null,impact:number|null,days:number,note?:React.ReactNode)=><div className="fx-detail"><dl><dt>翌日の平均</dt><dd>{fxMean(nextDayMean)}</dd><dt>全体の平均</dt><dd>{fxMean(future.baseline)}</dd><dt>差（影響度）</dt><dd>{impact===null?'—':fxNumber(impact)}</dd><dt>対象</dt><dd>{days}日（翌日の体調）</dd></dl>{note}</div>;
 const singleRow=(row:SingleFutureImpact)=><details className={`fx-row${row.tier==='reference'?' dim':''}`} key={row.tag} data-future-tag={row.tag}>
  <summary><span className="fx-head"><span className="fx-rank">{row.tier==='ranked'?fxRankedSingles.indexOf(row)+1:'–'}</span><span className="fx-tags"><TagMark catalog={catalog} name={row.tag}/></span><span className={`fx-val ${row.impact!==null&&row.impact>=0?'plus':'minus'}`}>{row.impact===null?'—':fxNumber(row.impact)}</span></span>
  {row.impact!==null&&fxBar(row.impact)}
  <span className="fx-meta"><span>翌日の平均 <b>{fxMean(row.nextDayMean)}</b></span><span>・</span><span>{row.days}日</span>{row.bandNote&&<><span>・</span><span>{row.bandNote}</span></>}{row.tier==='reference'&&<><span>・</span><span><b>参考値</b>（日数が少なめ）</span></>}</span></summary>
  {fxDetail(row.nextDayMean,row.impact,row.days,row.weekdayNote?<p>{row.weekdayNote}</p>:null)}
 </details>;
 const singleImpactOf=(name:string)=>future.singles.find(s=>s.tag===name&&s.tier!=='insufficient')?.impact??null;
 const comboSentence=(row:ComboFutureImpact)=>{
  const [a,b]=row.tags,ia=singleImpactOf(a),ib=singleImpactOf(b);
  if(row.impact===null||(ia===null&&ib===null))return null;
  if(ia===null||ib===null){const known=ia===null?b:a,knownValue=ia===null?ib:ia,missing=ia===null?a:b;return <p>単体では {known} {fxNumber(knownValue!)}（{missing} はまだ計算できません）。</p>;}
  const sum=ia+ib,diff=row.impact-sum;
  const relation=Math.abs(diff)<0.05?'単体の合計とほぼ同じです':diff>0?(diff<0.3?'単体の合計を少し上回っています':'単体の合計を上回っています'):(diff>-0.3?'単体の合計を少し下回っています':'単体の合計を下回っています');
  return <p>単体では {a} {fxNumber(ia)}、{b} {fxNumber(ib)}（合わせて {fxNumber(sum)}）。組み合わせの {fxNumber(row.impact)} は、{relation}。</p>;
 };
 const comboRow=(row:ComboFutureImpact)=><details className={`fx-row${row.tier==='reference'?' dim':''}`} key={row.tags.join('+')} data-future-combo={row.tags.join('+')}>
  <summary><span className="fx-head"><span className="fx-rank">{row.tier==='ranked'?fxRankedCombos.indexOf(row)+1:'–'}</span><span className="fx-tags"><TagMark catalog={catalog} name={row.tags[0]}/><span className="combo-join">＋</span><TagMark catalog={catalog} name={row.tags[1]}/></span><span className={`fx-val ${row.impact!==null&&row.impact>=0?'plus':'minus'}`}>{row.impact===null?'—':fxNumber(row.impact)}</span></span>
  {row.impact!==null&&fxBar(row.impact)}
  <span className="fx-meta"><span>翌日の平均 <b>{fxMean(row.nextDayMean)}</b></span><span>・</span><span>{row.days}日</span>{row.tier==='reference'&&<><span>・</span><span><b>参考値</b>（日数が少なめ）</span></>}</span></summary>
  {fxDetail(row.nextDayMean,row.impact,row.days,comboSentence(row))}
 </details>;
 return <section className="statistics"><h2>記録の統計</h2>
 <details className="stat-settings"><summary>統計の設定</summary>
 <div className="stat-settings-body"><label className="stat-settings-row"><span>相対評価の基準期間</span><select aria-label="相対評価の基準期間" value={windowDays===null?'all':'90'} onChange={e=>chooseWindow(e.target.value==='all'?null:90)}><option value="90">直近90日</option><option value="all">全期間</option></select></label>
 <p className="stat-settings-note">SDで示す相対評価は、この期間の記録のばらつきを基準に計算します。平均やポイントなどの絶対値の表示は、これまでどおり全期間のままです。この設定は統計画面だけのものです。</p></div>
 </details>
 <div className="stat-tabs" role="tablist" aria-label="統計の部門">
  {([['overview','オーバービュー'],['single','単体'],['combo','複合']] as const).map(([key,label])=><button type="button" role="tab" key={key} aria-selected={tab===key} className={tab===key?'on':''} onClick={()=>setTab(key)}>{label}</button>)}
 </div>
 {tab==='overview'&&<>
 <section className="stat-overview" aria-label="記録の概要">
 <div className="stat-hero">
  <div className="stat-big"><div className="stat-num">{metric(description.overall.mean)}</div><div className="stat-lbl">平均評価（5段階）</div></div>
  <div className="stat-big"><div className="stat-num">{description.overall.count}<small>件</small></div><div className="stat-lbl">総件数</div></div>
 </div>
 <div className="stat-sub">
  <div className="stat-sub-item"><div className="stat-sub-v">{description.recordedDays}日</div><div className="stat-sub-k">記録日数</div></div>
  <div className="stat-sub-item"><div className="stat-sub-v">{shareText(description.overall)}</div><div className="stat-sub-k">評価4・5の割合</div></div>
  <div className="stat-sub-item"><div className="stat-sub-v">{periodText(description.firstDay,description.lastDay)}</div><div className="stat-sub-k">期間</div></div>
 </div>
 {(description.invalidRecords>0||description.duplicates>0)&&<p className="stat-alert">無効記録{description.invalidRecords}件、重複{description.duplicates}件を除外しました。</p>}
 </section>
 <h3 className="stat-sec-title">評価分布</h3>
 {dist(description.overall.bins,'評価分布')}
 <h3 className="stat-sec-title">タグ別の記録</h3>
 {tagList}
 {results.length>0&&<details className="advanced-statistics"><summary className="stat-adv-summary">関連分析（条件を揃えた推定差）</summary>
 <div className="stat-adv-controls"><span className="pill">{info?.calendarDays}日間</span><span className="pill">相対評価の基準：{windowLabel}</span><span className="stat-adv-meta">評価4・5の割合の差（ポイント）。1日を1単位として集計。{info?.recordedDays}記録日／{info?.missingCalendarDays}欠損日。</span><span className="stat-adv-sort"><label className="small" htmlFor="association-sort">表示順</label><select id="association-sort" value={order} onChange={e=>setOrder(e.target.value)}><option value="tags">タグ順</option><option value="days">タグ記録日数の多い順</option><option value="estimate">推定差の大きい順（探索用）</option></select></span></div>
 {displayed.map(row=>{const tone=row.status==='uncertain'?'#b5b5b5':tagColorless(catalog,row.tag)?NEUTRALIZED_ACCENT:tagColorForTag(catalog,row.tag);return <details className="association-row" key={row.tag} data-tag={row.tag} data-status={row.status}><summary><span className="stat-rel-head"><TagMark catalog={catalog} name={row.tag}/><span className="stat-rel-est">{row.status==='not_estimable'?'評価できません':row.status==='uncertain'?'不確実':<>{number(row.estimatePp!)}<small> pt</small>{row.estimateSd!==null&&<small> ・ {sdText(row.estimateSd)}</small>}</>}</span></span>
 {row.estimatePp!==null&&<div className="association-chart" aria-label={`${row.tag} 推定差 ${number(row.estimatePp)}ポイント、推定幅 ${number(row.intervalPp![0])} から ${number(row.intervalPp![1])}`}><i className="association-zero"/><i className="association-range" style={{left:`${50+row.intervalPp![0]/2}%`,width:`${(row.intervalPp![1]-row.intervalPp![0])/2}%`,background:tone}}/><i className="association-point" style={{left:`${50+row.estimatePp/2}%`,background:tone}}/></div>}</summary>
 <div className="association-detail"><p>{row.estimatePp===null?'十分な比較条件が揃わないため、数値を出していません。':`推定差 ${number(row.estimatePp)}ポイント。95%ブロック再標本化区間 ${number(row.intervalPp![0])} ～ ${number(row.intervalPp![1])}。多数のタグ全体を同時に保証する区間ではありません。`}</p>
 {row.estimateSd!==null&&row.diagnostics.outcomeSdPp!==null&&<p>相対評価：基準期間（{windowLabel}）の日ごとの「評価4・5の割合」のばらつき（標準偏差 {number(row.diagnostics.outcomeSdPp)}ポイント）で割ると、標準化推定差は {sdText(row.estimateSd)}（区間 {sdText(row.intervalSd![0])} ～ {sdText(row.intervalSd![1])}）です。絶対差が小さくても、普段のばらつきに比べて大きいかどうかを読むための併記で、順位や因果を示すものではありません。</p>}
 <p>タグ記録{row.diagnostics.tagDays}日／タグ未記録{row.diagnostics.comparisonDays}日。条件が重なる比較対象は{row.diagnostics.matchedTagDays}日／{row.diagnostics.matchedComparisonDays}日（記録日の{Math.round(row.diagnostics.coverage*100)}%）。</p>
 <p>均衡換算{row.diagnostics.effectiveDays}日、14日ブロック{row.diagnostics.blocks}個。換算日数は独立した実効サンプル数ではありません。評価なし{row.diagnostics.missingRatingDays}日、前日評価なし{row.diagnostics.missingBaselineDays}日。</p>
 {row.reasonCodes.filter(code=>reasons[code]).map(code=><p key={code}>{reasons[code]}</p>)}<p className="footnote">前日の評価の中央値・曜日・暦四半期が同じ日のみを比較。日内の前後関係、他の行動、欠測の偏り、遅れて現れる変化は十分調整できません。モデル {row.modelVersion}</p></div></details>;})}
 </details>}
 <p className="stat-note">1投稿を1件として集計しています。体調を操作しなかった投稿は3（ふつう）として数え、記録のない日は補完しません。数量合計は、数量が未入力の記録を1として数えた、そのタグだけの合計です。関連分析は、前日の体調・曜日・季節などの条件を揃えたうえでの推定差で、行動・薬の効果や因果関係、良し悪しの順位を示すものではありません。件数が少ないタグは「評価できません」または「不確実」と表示されます。SDの付いた数値は相対評価で、基準期間（統計の設定で変更できます）のばらつきを1としたときの大きさです。</p>
 </>}
 {tab==='single'&&<>
 <h3 className="stat-sec-title stat-first">未来への影響 ─ 単体 <span className="stat-sec-sub">タグ1つのあとの体調</span></h3>
 <p className="fx-lead">タグのあった日の<b>翌日の体調</b>が、全体の平均と比べてどれだけ違ったか。良い影響はプラス、悪い影響はマイナス。記録の傾向を示すもので、因果関係ではありません。</p>
 <div className="fx-controls"><span className="win-chip">窓：翌日の体調</span><span className="fx-base">全体の平均 <b>{fxMean(future.baseline)}</b></span></div>
 <div className="fx-axis"><span>悪い影響</span><span>全体の平均</span><span>良い影響</span></div>
 {fxSingles.map(singleRow)}
 {fxSingles.length===0&&<p className="stat-side-note">計算できるタグがまだありません。翌日の体調まで記録がある日が5日たまると、参考値として表示されます。</p>}
 {fxSingleShort.length>0&&<div className="fx-short"><h5>まだ計算できないもの</h5>{fxSingleShort.map(row=><div className="fx-short-row" key={row.tag}><TagMark catalog={catalog} name={row.tag}/><span className="rest">{row.days}日 ・ あと{5-row.days}日で参考値</span></div>)}</div>}
 <h3 className="stat-sec-title">タグ別の記録</h3>
 {tagList}
 <p className="stat-note">影響度は、そのタグを記録した日の翌日の体調の平均から、全体の平均を引いたものです。体調は1日を1単位として、その日の記録の評点の平均で表します（翌日の平均も全体の平均も、1日ごとの平均をさらに平均したものです）。体調を操作しなかった記録は3として数えます。カレンダーの日スコアとは別の計算です。翌日の体調がある日が10日以上で順位に載せ、5〜9日は参考値として薄く表示し、5日未満は計算しません。タグ別の記録は、そのタグが付いた記録の件数の多い順です。</p>
 </>}
 {tab==='combo'&&<>
 <h3 className="stat-sec-title stat-first">未来への影響 ─ 複合 <span className="stat-sec-sub">組み合わせのあとの体調</span></h3>
 <p className="fx-lead">2つのタグが<b>同じ記録に付いた日</b>の、翌日の体調。単体の影響の合計と比べると、組み合わせで強まる・打ち消し合う関係が見えます。</p>
 <div className="fx-controls"><span className="win-chip">窓：翌日の体調</span><span className="fx-base">全体の平均 <b>{fxMean(future.baseline)}</b></span></div>
 <div className="fx-axis"><span>悪い影響</span><span>全体の平均</span><span>良い影響</span></div>
 {fxCombos.map(comboRow)}
 {fxCombos.length===0&&<p className="stat-side-note">計算できる組み合わせがまだありません。同じ記録に2つのタグが付いた日がたまると表示されます。</p>}
 {future.chains.length>0&&<><h3 className="stat-sec-title">つながりの癖 ─ 連鎖 <span className="stat-sec-sub">同日のうちに続く順番</span></h3>
 {future.chains.map(chain=><div className="chain-row" key={`${chain.from}→${chain.to}`}><div className="chain-head"><TagMark catalog={catalog} name={chain.from}/><span className="chain-arrow">→</span><TagMark catalog={catalog} name={chain.to}/><span className="chain-rate">{Math.round(chain.share*100)}<small>%</small></span></div><p className="fx-meta flat"><span>{chain.from}のあった <b>{chain.baseDays}日</b> のうち {chain.followDays}日</span><span>・</span><span>{chain.atNight?'同日の夜に続く':'同日のうちに続く'}</span></p></div>)}</>}
 {fxComboShort.length>0&&<div className="fx-short"><h5>まだ計算できないもの</h5>{fxComboShort.map(row=><div className="fx-short-row" key={row.tags.join('+')}><TagMark catalog={catalog} name={row.tags[0]}/><span className="combo-join">＋</span><TagMark catalog={catalog} name={row.tags[1]}/><span className="rest">{row.days}日 ・ あと{5-row.days}日で参考値</span></div>)}</div>}
 <p className="stat-note">組み合わせは、同じ記録に付いたタグのペアだけを日単位で数えます。影響度の定義（翌日の体調の平均 − 全体の平均）と標本の扱い（10日以上で順位・5〜9日は参考値・5日未満は計算しない）は単体部門と同じです。連鎖は、前のタグのあった日のうち、同日のうちに後のタグの記録が続いた日の割合で、前のタグが10日以上ある組み合わせだけを表示します。</p>
 </>}
 </section>;
}
