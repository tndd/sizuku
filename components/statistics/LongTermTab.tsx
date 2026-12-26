'use client';
import { useState } from 'react';
import {
  LONG_TERM_SPANS,
  type LongTermAnalysis,
  type LongTermSpan,
  type PhaseComparison,
} from '../../lib/statistics/long-term';
import type { Catalog } from '../../lib/tags';
import { NEUTRALIZED_ACCENT, tagColorForTag } from '../../lib/tag-charts';
import { tagColorless } from '../../lib/tags';
import { OverlayTimelineChart } from './TrendChart';

const fmt = (v: number | null, digits = 2) => (v === null ? '—' : v.toFixed(digits));
const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
const signed = (v: number | null, digits = 2) => {
  if (v === null) return '—';
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  if (r === 0) return (0).toFixed(digits);
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(digits)}`;
};
const signedPts = (v: number | null) => {
  if (v === null) return '—';
  const pts = Math.round(v * 100);
  if (pts === 0) return '±0pt';
  return `${pts > 0 ? '+' : '−'}${Math.abs(pts)}pt`;
};

function deltaTone(v: number | null, lowerIsBetter = false, threshold = 0.05): string {
  if (v === null) return 'is-neutral';
  const effective = lowerIsBetter ? -v : v;
  if (effective >= threshold) return 'is-good';
  if (effective <= -threshold) return 'is-bad';
  return 'is-neutral';
}

function ComparisonCards({ comparison }: { comparison: PhaseComparison }) {
  const { before, after } = comparison;
  const insufficient = before.recordedDays === 0 || after.recordedDays === 0;

  return (
    <div className="stat-card">
      <div className="stat-card-head">
        <h3>
          {before.label}（{before.recordedDays}日） → {after.label}（{after.recordedDays}日）
        </h3>
        {comparison.meanInterval && (
          <span className="stat-card-meta">
            平均差の目安 {signed(comparison.meanInterval[0], 2)} 〜{' '}
            {signed(comparison.meanInterval[1], 2)}
          </span>
        )}
      </div>

      {insufficient ? (
        <p className="stat-empty-inline">
          片側の期間に記録日がないため比較できません。区切り日や比較幅を調整してください。
        </p>
      ) : (
        <div className="stat-phase-grid">
          <div className="stat-phase-metric">
            <span className="stat-kpi-label">日ごとの平均体調</span>
            <div className="stat-phase-values">
              <span>{fmt(before.mean, 2)}</span>
              <span className="stat-arrow">→</span>
              <strong>{fmt(after.mean, 2)}</strong>
            </div>
            <span className={`stat-delta-pill ${deltaTone(comparison.meanDiff, false, 0.15)}`}>
              {signed(comparison.meanDiff, 2)}
            </span>
          </div>

          <div className="stat-phase-metric">
            <span className="stat-kpi-label">しんどい日（2.5未満）</span>
            <div className="stat-phase-values">
              <span>{pct(before.lowDayShare)}</span>
              <span className="stat-arrow">→</span>
              <strong>{pct(after.lowDayShare)}</strong>
            </div>
            <span className={`stat-delta-pill ${deltaTone(comparison.lowDayShareDiff, true, 0.05)}`}>
              {signedPts(comparison.lowDayShareDiff)}
            </span>
          </div>

          <div className="stat-phase-metric">
            <span className="stat-kpi-label">好調な日（3.5以上）</span>
            <div className="stat-phase-values">
              <span>{pct(before.highDayShare)}</span>
              <span className="stat-arrow">→</span>
              <strong>{pct(after.highDayShare)}</strong>
            </div>
            <span
              className={`stat-delta-pill ${deltaTone(comparison.highDayShareDiff, false, 0.05)}`}
            >
              {signedPts(comparison.highDayShareDiff)}
            </span>
          </div>

          <div className="stat-phase-metric">
            <span className="stat-kpi-label">波のばらつき（SD）</span>
            <div className="stat-phase-values">
              <span>{fmt(before.sd, 2)}</span>
              <span className="stat-arrow">→</span>
              <strong>{fmt(after.sd, 2)}</strong>
            </div>
            <span className={`stat-delta-pill ${deltaTone(comparison.sdDiff, true, 0.08)}`}>
              {signed(comparison.sdDiff, 2)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LongTermTab({
  analysis,
  onSelectTag,
  onSplitDay,
  onSpanDays,
  catalog,
  colors,
}: {
  analysis: LongTermAnalysis;
  onSelectTag: (tag: string) => void;
  onSplitDay: (day: string | null) => void;
  onSpanDays: (span: LongTermSpan) => void;
  catalog: Catalog;
  colors: readonly string[];
}) {
  const [compareMode, setCompareMode] = useState<'beforeAfter' | 'presence'>('beforeAfter');

  if (!analysis.tagOptions.length || !analysis.tag) {
    return (
      <div className="stat-card">
        <p className="stat-empty-inline">
          タグ付きの記録がまだありません。定時薬や習慣をタグで記録すると、期間前後や用量ごとの変化を比較できます。
        </p>
      </div>
    );
  }

  const tagColor = tagColorless(catalog, analysis.tag)
    ? NEUTRALIZED_ACCENT
    : tagColorForTag(catalog, analysis.tag);
  const currentOption = analysis.tagOptions.find((o) => o.tag === analysis.tag);

  return (
    <div className="stat-stack">
      <div className="stat-control-card">
        <label className="stat-select-field">
          <span>対象タグ</span>
          <select
            aria-label="比較するタグ"
            value={analysis.tag}
            onChange={(e) => {
              onSelectTag(e.target.value);
              onSplitDay(null);
            }}
          >
            {analysis.tagOptions.map((opt) => (
              <option key={opt.tag} value={opt.tag}>
                {opt.tag}（{opt.days}日）
              </option>
            ))}
          </select>
        </label>
        <p className="stat-lead compact">
          薬ごとにタグを分けておくと、定時薬の開始・増減による底の深さや安定度の変化を個別に確認できます。
        </p>
      </div>

      <section className="stat-card">
        <div className="stat-card-head">
          <h3>体調と「{analysis.tag}」の推移</h3>
          <span className="stat-card-meta">
            {currentOption?.days ?? 0}日記録
          </span>
        </div>
        <OverlayTimelineChart
          timeline={analysis.timeline}
          splitDay={compareMode === 'beforeAfter' ? analysis.splitDay : null}
          tagLabel={analysis.tag}
          tagColor={tagColor}
          colors={colors}
        />
      </section>

      <div className="stat-period-bar" role="group" aria-label="比較方法">
        <button
          type="button"
          className={compareMode === 'beforeAfter' ? 'is-active' : ''}
          aria-pressed={compareMode === 'beforeAfter'}
          onClick={() => setCompareMode('beforeAfter')}
        >
          開始・変更の前後比較
        </button>
        <button
          type="button"
          className={compareMode === 'presence' ? 'is-active' : ''}
          aria-pressed={compareMode === 'presence'}
          onClick={() => setCompareMode('presence')}
        >
          記録あり日 vs なし日
        </button>
      </div>

      {compareMode === 'beforeAfter' && (
        <div className="stat-split-controls">
          <label className="stat-date-field">
            <span>区切り日（開始・変更日）</span>
            <input
              type="date"
              aria-label="比較の区切り日"
              value={analysis.splitDay ?? ''}
              onChange={(e) => onSplitDay(e.target.value || null)}
            />
          </label>
          <div className="stat-span-pills" role="group" aria-label="前後比較の幅">
            {LONG_TERM_SPANS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={analysis.spanDays === sp.days ? 'is-active' : ''}
                aria-pressed={analysis.spanDays === sp.days}
                onClick={() => onSpanDays(sp.days)}
              >
                {sp.label}
              </button>
            ))}
          </div>
          {currentOption?.firstDay && currentOption.firstDay !== analysis.splitDay && (
            <button
              type="button"
              className="stat-link-btn"
              onClick={() => onSplitDay(currentOption.firstDay)}
            >
              初回記録日（{currentOption.firstDay}）に合わせる
            </button>
          )}
        </div>
      )}

      {compareMode === 'beforeAfter' && analysis.beforeAfter && (
        <ComparisonCards comparison={analysis.beforeAfter} />
      )}

      {compareMode === 'presence' && analysis.presence && (
        <ComparisonCards comparison={analysis.presence} />
      )}

      {analysis.doseGroups.length > 0 && (
        <section className="stat-card">
          <div className="stat-card-head">
            <h3>数量（用量）ごとの体調</h3>
            <span className="stat-card-meta">1日あたりの合計数量</span>
          </div>
          <table className="stat-table">
            <thead>
              <tr>
                <th>1日の数量</th>
                <th>日数</th>
                <th>平均体調</th>
                <th>しんどい日</th>
                <th>好調な日</th>
              </tr>
            </thead>
            <tbody>
              {analysis.doseGroups.map((g) => (
                <tr key={g.quantity}>
                  <td>×{g.quantity}</td>
                  <td>{g.days}日</td>
                  <td>
                    <strong>{fmt(g.mean, 2)}</strong>
                  </td>
                  <td>{pct(g.lowDayShare)}</td>
                  <td>{pct(g.highDayShare)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <p className="stat-note">
        期間前後の比較は季節や生活イベントの影響も含まれます。服薬の変更・中止を検討する際は、この記録を客観的な振り返り材料として主治医へご相談ください。
      </p>
    </div>
  );
}
