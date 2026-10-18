'use client';
import {useMemo,useState} from 'react';
import type {Archive} from '../lib/model';
import {analyzeTagAssociations} from '../lib/statistics/association';
const reasons:Record<string,string>={
 calendar_span_too_large:'記録期間が長すぎます。日付を確認してください',no_records:'記録がありません',no_tag_records:'このタグの記録がありません',
 state_responsive_requires_pre_event_and_confirmed_comparator:'状態を受けて使うタグは、使用前の状態と比較条件を確認できるまで評価しません',
 no_comparable_unrecorded:'タグ未記録の比較日がありません',inseparable_cotags:'同時に記録された別タグと区別できません',outcome_missing:'評価が記録されていません',baseline_unconfirmed:'前日の評価を確認できません',no_overlap:'似た条件の比較日がありません',sparse_comparable_days:'比較可能な日数・期間が不足しています',bootstrap_unstable:'推定幅が安定しません',unstable_over_time:'期間の前半と後半で不安定です',limited_overlap_coverage:'比較できる日の割合が低い状態です',interval_crosses_zero:'推定幅が差ゼロを含みます',degenerate_bootstrap_interval:'推定幅を十分に評価できません'};
const number=(n:number)=>`${n>0?'+':''}${n.toFixed(1)}`;
export default function Statistics({archive,demo}:{archive:Archive;demo:boolean}){
 const [order,setOrder]=useState('tags');
 const timeZone=demo?Intl.DateTimeFormat().resolvedOptions().timeZone:'Asia/Tokyo';
 const results=useMemo(()=>analyzeTagAssociations(archive.records,archive.tags,{timeZone,stateResponsiveTags:['服薬',...archive.catalog?.tags.filter(t=>t.unit==='錠').map(t=>t.name)??[]]}),[archive,timeZone]);
 if(!archive.records.length)return <section className="statistics empty-analysis"><h2>タグと体調の関連</h2><p>まだ記録がありません。前日の体調と比較できる日があると、記録上の関連を計算します。</p></section>;
 const info=results[0]?.diagnostics;
 const displayed=[...results].sort((a,b)=>order==='days'?b.diagnostics.tagDays-a.diagnostics.tagDays:order==='estimate'?(b.estimatePp??-Infinity)-(a.estimatePp??-Infinity):0);
 return <section className="statistics"><div className="section-heading"><h2>タグと体調の関連</h2><span className="pill">{info?.calendarDays}日間</span></div>
 <p className="association-notice">タグを記録した日と、記録しなかった日の比較です。行動・薬の効果や因果関係、良し悪しの順位ではありません。</p>
 <label className="small" htmlFor="association-method">集計方式</label><select id="association-method" className="method" value="matched" disabled><option value="matched">前日の体調・曜日・季節を揃えた比較</option></select>
 <p className="small">評価4・5の割合の差（ポイント）。1日を1単位として集計。{info?.recordedDays}記録日／{info?.missingCalendarDays}欠損日、評価未記録{info?.unconfirmedRatings}件。</p>
 <label className="small" htmlFor="association-sort">表示順</label><select id="association-sort" value={order} onChange={e=>setOrder(e.target.value)}><option value="tags">タグ順</option><option value="days">タグ記録日数の多い順</option><option value="estimate">推定差の大きい順（探索用）</option></select>
 <p className="footnote">並べ替えは表示上の整理です。タグごとに比較できる日が異なるため、順位は付けません。灰色は不確実な推定です。未記録は「していない」の確認ではありません。</p>
 {displayed.map(row=><details className="association-row" key={row.tag} data-tag={row.tag} data-status={row.status}><summary><span className="association-name">{row.tag}</span><span>{row.status==='not_estimable'?'評価できません':row.status==='uncertain'?'不確実':`${number(row.estimatePp!)} pt`}</span>
 {row.estimatePp!==null&&<div className="association-chart" aria-label={`${row.tag} 推定差 ${number(row.estimatePp)}ポイント、推定幅 ${number(row.intervalPp![0])} から ${number(row.intervalPp![1])}`}><i className="association-zero"/><i className="association-range" style={{left:`${50+row.intervalPp![0]/2}%`,width:`${(row.intervalPp![1]-row.intervalPp![0])/2}%`}}/><i className="association-point" style={{left:`${50+Math.min(0,row.estimatePp)/2}%`,width:`${Math.abs(row.estimatePp)/2}%`,background:row.status==='uncertain'?'var(--muted)':row.estimatePp>0?'#7ea795':'#c88787'}}/></div>}</summary>
 <div className="association-detail"><p>{row.estimatePp===null?'十分な比較条件が揃わないため、数値を出していません。':`推定差 ${number(row.estimatePp)}ポイント。95%ブロック再標本化区間 ${number(row.intervalPp![0])} ～ ${number(row.intervalPp![1])}。多数のタグ全体を同時に保証する区間ではありません。`}</p>
 <p>タグ記録{row.diagnostics.tagDays}日／タグ未記録{row.diagnostics.comparisonDays}日。条件が重なる比較対象は{row.diagnostics.matchedTagDays}日／{row.diagnostics.matchedComparisonDays}日（記録日の{Math.round(row.diagnostics.coverage*100)}%）。</p>
 <p>均衡換算{row.diagnostics.effectiveDays}日、14日ブロック{row.diagnostics.blocks}個。換算日数は独立した実効サンプル数ではありません。評価なし{row.diagnostics.missingRatingDays}日、前日評価なし{row.diagnostics.missingBaselineDays}日。</p>
 {row.reasonCodes.filter(code=>reasons[code]).map(code=><p key={code}>{reasons[code]}</p>)}<p className="footnote">前日の評価の中央値・曜日・暦四半期が同じ日のみを比較。日内の前後関係、他の行動、欠測の偏り、遅れて現れる変化は十分調整できません。モデル {row.modelVersion}</p></div></details>)}
 </section>;
}
