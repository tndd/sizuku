'use client';
import {
  OVERVIEW_PERIODS,
  type OverviewAnalysis,
  type OverviewPeriod,
} from '../../lib/statistics/overview';
import type { Catalog } from '../../lib/tags';
import { formatTagChartValue } from '../../lib/tag-charts';
import { TagMark } from '../TagControls';
import { TrendChart } from './TrendChart';

const fmt = (v: number | null, digits = 1) => (v === null ? '—' : v.toFixed(digits));
const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);

function periodRange(first: string | null, last: string | null): string {
  if (!first || !last) return '記録なし';
  const parse = (d: string) => {
    const [y, m, day] = d.split('-');
    return { y, m: Number(m), day: Number(day) };
  };
  const a = parse(first);
  const b = parse(last);
  return a.y === b.y
    ? `${a.y}/${a.m}/${a.day} – ${b.m}/${b.day}`
    : `${a.y}/${a.m}/${a.day} – ${b.y}/${b.m}/${b.day}`;
}

export default function OverviewTab({
  overview,
  period,
  onPeriod,
  catalog,
  colors,
  onInspectTag,
}: {
  overview: OverviewAnalysis;
  period: OverviewPeriod;
  onPeriod: (next: OverviewPeriod) => void;
  catalog: Catalog;
  colors: readonly string[];
  onInspectTag: (tag: string, target: 'short' | 'long') => void;
}) {
  const maxBin = Math.max(...overview.bins, 1);

  return (
    <div className="stat-stack">
      <div className="stat-period-bar" role="group" aria-label="集計期間">
        {OVERVIEW_PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={period === item.id ? 'is-active' : ''}
            aria-pressed={period === item.id}
            onClick={() => onPeriod(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="stat-period-caption">
        {periodRange(overview.firstDay, overview.lastDay)} ・ {overview.recordedDays}日（
        {overview.recordCount}件）
      </p>

      {(overview.invalidRecords > 0 || overview.duplicates > 0) && (
        <p className="stat-alert">
          無効記録 {overview.invalidRecords}件・重複 {overview.duplicates}件を除外しています。
        </p>
      )}

      <div className="stat-kpi-grid" aria-label="期間のサマリー">
        <div className="stat-kpi-card">
          <span className="stat-kpi-label">日ごとの平均体調</span>
          <strong className="stat-kpi-value">{fmt(overview.dailyMean)}</strong>
          <span className="stat-kpi-sub">
            安定度（ばらつき） {overview.dailySd !== null ? `±${overview.dailySd.toFixed(2)}` : '—'}
          </span>
        </div>
        <div className="stat-kpi-card">
          <span className="stat-kpi-label">好調な日（3.5以上）</span>
          <strong className="stat-kpi-value is-good">{pct(overview.highDayShare)}</strong>
          <span className="stat-kpi-sub">しんどい日（2.5未満） {pct(overview.lowDayShare)}</span>
        </div>
      </div>

      {overview.series.length > 0 && (
        <section className="stat-card">
          <div className="stat-card-head">
            <h3>体調の推移</h3>
            <span className="stat-card-meta">日ごとの平均と7日移動平均</span>
          </div>
          <TrendChart series={overview.series} colors={colors} />
        </section>
      )}

      <section className="stat-card">
        <div className="stat-card-head">
          <h3>評価の分布</h3>
          <span className="stat-card-meta">{overview.recordCount}件</span>
        </div>
        <div
          className="stat-dist"
          role="img"
          aria-label={`評価分布：${overview.bins.map((n, i) => `${i + 1}が${n}件`).join(' / ')}`}
        >
          {overview.bins.map((count, i) => (
            <div className="stat-dist-row" key={i}>
              <span className="stat-dist-label">{i + 1}</span>
              <span className="stat-dist-track">
                <span
                  className="stat-dist-bar"
                  style={{ width: `${(count / maxBin) * 100}%`, background: colors[i] }}
                />
              </span>
              <span className="stat-dist-count">{count}件</span>
            </div>
          ))}
        </div>
      </section>

      <section className="stat-card">
        <div className="stat-card-head">
          <h3>曜日と時間帯のリズム</h3>
          <span className="stat-card-meta">平均体調（1〜5）</span>
        </div>
        <div className="stat-rhythm-grid">
          <div className="stat-rhythm-block">
            <h4>曜日別</h4>
            <div className="stat-mini-bars">
              {overview.weekdays.map((w) => {
                const h = w.mean !== null ? Math.max(10, ((w.mean - 1) / 4) * 100) : 0;
                const color =
                  w.mean !== null ? colors[Math.max(0, Math.min(4, Math.round(w.mean) - 1))] : undefined;
                return (
                  <div className="stat-mini-col" key={w.weekday}>
                    <span className="stat-mini-val">{w.mean !== null ? w.mean.toFixed(1) : '—'}</span>
                    <span className="stat-mini-track">
                      {w.mean !== null && (
                        <span className="stat-mini-fill" style={{ height: `${h}%`, background: color }} />
                      )}
                    </span>
                    <span className={`stat-mini-lbl${w.weekday === 0 ? ' is-sunday' : ''}`}>
                      {w.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="stat-rhythm-block">
            <h4>時間帯別</h4>
            <div className="stat-mini-bars">
              {overview.timeBands.map((b) => {
                const h = b.mean !== null ? Math.max(10, ((b.mean - 1) / 4) * 100) : 0;
                const color =
                  b.mean !== null ? colors[Math.max(0, Math.min(4, Math.round(b.mean) - 1))] : undefined;
                return (
                  <div className="stat-mini-col" key={b.id}>
                    <span className="stat-mini-val">{b.mean !== null ? b.mean.toFixed(1) : '—'}</span>
                    <span className="stat-mini-track">
                      {b.mean !== null && (
                        <span className="stat-mini-fill" style={{ height: `${h}%`, background: color }} />
                      )}
                    </span>
                    <span className="stat-mini-lbl">{b.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="stat-card">
        <div className="stat-card-head">
          <h3>期間内のタグ</h3>
          <span className="stat-card-meta">タップして効き目を確認</span>
        </div>
        {overview.tags.length === 0 ? (
          <p className="stat-empty-inline">この期間にタグ付きの記録はありません。</p>
        ) : (
          <div className="stat-tag-list">
            {overview.tags.map((row) => (
              <div className="stat-tag-item" key={row.tag} data-overview-tag={row.tag}>
                <div className="stat-tag-item-main">
                  <TagMark catalog={catalog} name={row.tag} />
                  <div className="stat-tag-item-nums">
                    <strong>{fmt(row.mean)}</strong>
                    <span>
                      {row.days}日 ・ 数量 {formatTagChartValue(row.quantity)}
                    </span>
                  </div>
                </div>
                <div className="stat-tag-item-actions">
                  <button
                    type="button"
                    className="stat-link-btn"
                    onClick={() => onInspectTag(row.tag, 'short')}
                  >
                    短期反応
                  </button>
                  <button
                    type="button"
                    className="stat-link-btn"
                    onClick={() => onInspectTag(row.tag, 'long')}
                  >
                    期間比較
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
