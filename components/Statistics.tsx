'use client';
import {useMemo,useState} from 'react';
import type {Archive} from '../lib/model';
import {catalogFor} from '../lib/model';
import {lightRatingColors} from '../lib/appearance';
import {analyzeTagAssociations} from '../lib/statistics/association';
import {describeRecords, type RatingSummary} from '../lib/statistics/descriptive';
import {formatTagChartValue,tagChartColorForTag} from '../lib/tag-charts';
import {TagMark} from './TagControls';
const reasons:Record<string,string>={
 calendar_span_too_large:'記録期間が長すぎます。日付を確認してください',no_records:'記録がありません',no_tag_records:'このタグの記録がありません',
 state_responsive_requires_pre_event_and_confirmed_comparator:'状態を受けて使うタグは、使用前の状態と比較条件を確認できるまで評価しません',
 no_comparable_unrecorded:'タグ未記録の比較日がありません',inseparable_cotags:'同時に記録された別タグと区別できません',outcome_missing:'評価が記録されていません',baseline_unconfirmed:'前日の評価を確認できません',no_overlap:'似た条件の比較日がありません',sparse_comparable_days:'比較可能な日数・期間が不足しています',bootstrap_unstable:'推定幅が安定しません',unstable_over_time:'期間の前半と後半で不安定です',limited_overlap_coverage:'比較できる日の割合が低い状態です',interval_crosses_zero:'推定幅が差ゼロを含みます',degenerate_bootstrap_interval:'推定幅を十分に評価できません'};
const number=(n:number)=>`${n>0?'+':''}${n.toFixed(1)}`;
const shareText=(value:RatingSummary)=>value.highShare===null?'記録なし':(value.highShare*100).toLocaleString('ja-JP',{maximumSignificantDigits:3})+'%';
const periodText=(first:string|null,last:string|null)=>{
 if(!first||!last)return '記録なし';
 const part=(d:string)=>{const [y,m,day]=d.split('-');return {y,m:Number(m),day:Number(day)};};
 const a=part(first),b=part(last);
 return a.y===b.y?`${a.m}/${a.day} – ${b.m}/${b.day}`:`${a.y}/${a.m}/${a.day} – ${b.y}/${b.m}/${b.day}`;
};
export default function Statistics({archive,demo,colors=lightRatingColors}:{archive:Archive;demo:boolean;colors?:string[]}){
 const [order,setOrder]=useState('tags');
 const timeZone=demo?Intl.DateTimeFormat().resolvedOptions().timeZone:'Asia/Tokyo';
 const catalog=useMemo(()=>catalogFor(archive),[archive]);
 const analysis=useMemo(()=>{
  try{return {description:describeRecords(archive.records,archive.tags,timeZone),results:analyzeTagAssociations(archive.records,archive.tags,{timeZone,stateResponsiveTags:['服薬',...archive.catalog?.tags.filter(t=>t.unit==='錠').map(t=>t.name)??[]]}),error:null};}
  catch{return {description:null,results:[],error:'統計を計算できませんでした。記録の形式や重複を確認してください。保存済みの記録は変更していません。'};}
 },[archive,timeZone]);
 if(analysis.error||!analysis.description)return <section className="statistics"><h2>記録の統計</h2><p role="alert">{analysis.error}</p></section>;
 const {description,results}=analysis;
 if(!archive.records.length)return <section className="statistics empty-analysis"><h2>タグと体調の関連</h2><p>まだ記録がありません。前日の体調と比較できる日があると、記録上の関連を計算します。</p></section>;
 const info=results[0]?.diagnostics;
 const metric=(value:number|null,digits=1)=>value===null?'記録なし':value.toFixed(digits);
 const dist=(bins:number[],label:string)=><div className="stat-dist" role="img" aria-label={`${label}：${bins.map((n,i)=>`${i+1}：${n}件`).join(' / ')}`}>{bins.map((n,i)=><div className="stat-dist-row" key={i}><span className="stat-dist-label">{i+1}</span><span className="stat-dist-track"><span className="stat-dist-bar" style={{width:`${n/Math.max(...bins,1)*100}%`,background:colors[i]}}/></span><span className="stat-dist-count">{n}件</span></div>)}</div>;
 const displayed=[...results].sort((a,b)=>order==='days'?b.diagnostics.tagDays-a.diagnostics.tagDays:order==='estimate'?(b.estimatePp??-Infinity)-(a.estimatePp??-Infinity):0);
 return <section className="statistics"><h2>記録の統計</h2>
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
 {description.tags.length===0&&<p>比較するタグがありません。記録はそのまま保存されています。</p>}
 {description.tags.map(row=><details className="stat-tag-row" key={row.tag} data-descriptive-tag={row.tag}><summary><TagMark catalog={catalog} name={row.tag}/><span className="stat-tag-nums"><span className="stat-tag-n1">{formatTagChartValue(row.quantity)}</span><span className="stat-tag-n2">数量合計 ・ {row.present.count}件</span></span></summary>
 <div className="stat-breakdown">
  <div className="stat-bd"><div className="stat-bd-k">タグあり（{row.present.count}件）</div><div className="stat-bd-v">平均 {metric(row.present.mean)}{row.present.count>0&&<small> ／ {row.recordedDays}日</small>}</div><div className="stat-bd-s">評価4・5 {shareText(row.present)}</div></div>
  <div className="stat-bd"><div className="stat-bd-k">タグなし（{row.absent.count}件）</div><div className="stat-bd-v">平均 {metric(row.absent.mean)}</div><div className="stat-bd-s">評価4・5 {shareText(row.absent)}</div></div>
 </div>
 {(!row.present.count||!row.absent.count)&&<p className="stat-side-note">片側の記録がないため比較できません。存在する側の記録だけを表示しています。</p>}
 {row.present.count>0&&<div className="stat-mini"><p className="stat-mini-title">タグありの評価分布</p>{dist(row.present.bins,'タグありの評価分布')}</div>}
 </details>)}
 {results.length>0&&<details className="advanced-statistics"><summary className="stat-adv-summary">関連分析（条件を揃えた推定差）</summary>
 <div className="stat-adv-controls"><span className="pill">{info?.calendarDays}日間</span><span className="stat-adv-meta">評価4・5の割合の差（ポイント）。1日を1単位として集計。{info?.recordedDays}記録日／{info?.missingCalendarDays}欠損日。</span><span className="stat-adv-sort"><label className="small" htmlFor="association-sort">表示順</label><select id="association-sort" value={order} onChange={e=>setOrder(e.target.value)}><option value="tags">タグ順</option><option value="days">タグ記録日数の多い順</option><option value="estimate">推定差の大きい順（探索用）</option></select></span></div>
 {displayed.map(row=>{const tone=row.status==='uncertain'?'#b5b5b5':tagChartColorForTag(row.tag);return <details className="association-row" key={row.tag} data-tag={row.tag} data-status={row.status}><summary><span className="stat-rel-head"><TagMark catalog={catalog} name={row.tag}/><span className="stat-rel-est">{row.status==='not_estimable'?'評価できません':row.status==='uncertain'?'不確実':<>{number(row.estimatePp!)}<small> pt</small></>}</span></span>
 {row.estimatePp!==null&&<div className="association-chart" aria-label={`${row.tag} 推定差 ${number(row.estimatePp)}ポイント、推定幅 ${number(row.intervalPp![0])} から ${number(row.intervalPp![1])}`}><i className="association-zero"/><i className="association-range" style={{left:`${50+row.intervalPp![0]/2}%`,width:`${(row.intervalPp![1]-row.intervalPp![0])/2}%`,background:tone}}/><i className="association-point" style={{left:`${50+row.estimatePp/2}%`,background:tone}}/></div>}</summary>
 <div className="association-detail"><p>{row.estimatePp===null?'十分な比較条件が揃わないため、数値を出していません。':`推定差 ${number(row.estimatePp)}ポイント。95%ブロック再標本化区間 ${number(row.intervalPp![0])} ～ ${number(row.intervalPp![1])}。多数のタグ全体を同時に保証する区間ではありません。`}</p>
 <p>タグ記録{row.diagnostics.tagDays}日／タグ未記録{row.diagnostics.comparisonDays}日。条件が重なる比較対象は{row.diagnostics.matchedTagDays}日／{row.diagnostics.matchedComparisonDays}日（記録日の{Math.round(row.diagnostics.coverage*100)}%）。</p>
 <p>均衡換算{row.diagnostics.effectiveDays}日、14日ブロック{row.diagnostics.blocks}個。換算日数は独立した実効サンプル数ではありません。評価なし{row.diagnostics.missingRatingDays}日、前日評価なし{row.diagnostics.missingBaselineDays}日。</p>
 {row.reasonCodes.filter(code=>reasons[code]).map(code=><p key={code}>{reasons[code]}</p>)}<p className="footnote">前日の評価の中央値・曜日・暦四半期が同じ日のみを比較。日内の前後関係、他の行動、欠測の偏り、遅れて現れる変化は十分調整できません。モデル {row.modelVersion}</p></div></details>;})}
 </details>}
 <p className="stat-note">1投稿を1件として集計しています。体調を操作しなかった投稿は3（ふつう）として数え、記録のない日は補完しません。数量合計は、数量が未入力の記録を1として数えた、そのタグだけの合計です。関連分析は、前日の体調・曜日・季節などの条件を揃えたうえでの推定差で、行動・薬の効果や因果関係、良し悪しの順位を示すものではありません。件数が少ないタグは「評価できません」または「不確実」と表示されます。</p>
 </section>;
}
