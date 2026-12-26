'use client';
import {
  SHORT_TERM_WINDOWS,
  type ShortTermOverview,
  type ShortTermTagAnalysis,
  type ShortTermWindow,
} from '../../lib/statistics/short-term';
import type { Catalog } from '../../lib/tags';
import { TagMark } from '../TagControls';

const signed = (v: number | null, digits = 2) => {
  if (v === null) return '—';
  const rounded = Math.round(v * 10 ** digits) / 10 ** digits;
  if (rounded === 0) return (0).toFixed(digits);
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(digits)}`;
};

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);

function formatElapsed(minutes: number | null): string {
  if (minutes === null) return '翌日';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}分後`;
  if (m === 0) return `${h}時間後`;
  return `${h}時間${m}分後`;
}

function formatEpisodeTime(at: string, local: boolean): string {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: local ? undefined : 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(at));
}

function toneClass(value: number | null): string {
  if (value === null) return 'is-neutral';
  if (value >= 0.15) return 'is-good';
  if (value <= -0.15) return 'is-bad';
  return 'is-neutral';
}

function EffectBar({
  value,
  interval,
}: {
  value: number;
  interval: [number, number] | null;
}) {
  const maxAbs = 2;
  const clampPct = (v: number) => Math.max(0, Math.min(100, 50 + (v / maxAbs) * 50));
  const zero = 50;
  const point = clampPct(value);
  const barLeft = Math.min(zero, point);
  const barWidth = Math.abs(point - zero);

  return (
    <div className="effect-bar-track" aria-hidden="true">
      <span className="effect-bar-zero" />
      {interval && (
        <span
          className="effect-bar-ci"
          style={{
            left: `${clampPct(interval[0])}%`,
            width: `${Math.max(1, clampPct(interval[1]) - clampPct(interval[0]))}%`,
          }}
        />
      )}
      <span
        className={`effect-bar-fill ${toneClass(value)}`}
        style={{ left: `${barLeft}%`, width: `${barWidth}%` }}
      />
      <span className={`effect-bar-dot ${toneClass(value)}`} style={{ left: `${point}%` }} />
    </div>
  );
}

function TagReactionCard({
  row,
  catalog,
  local,
  defaultOpen,
}: {
  row: ShortTermTagAnalysis;
  catalog: Catalog;
  local: boolean;
  defaultOpen: boolean;
}) {
  const activeStrata = row.byStartRating.filter((s) => s.tagCount > 0);
  const missingFollows = row.totalTagEvents - row.pairedCount;

  return (
    <details
      className={`stat-card stat-reaction-card${row.tier === 'few' ? ' is-muted' : ''}`}
      data-short-tag={row.tag}
      open={defaultOpen}
    >
      <summary className="stat-reaction-summary">
        <div className="stat-reaction-head">
          <TagMark catalog={catalog} name={row.tag} />
          <div className="stat-reaction-badges">
            {row.tier === 'reference' && <span className="stat-badge">参考</span>}
            {row.tier === 'few' && <span className="stat-badge">少数</span>}
            <span className={`stat-effect-num ${toneClass(row.netEffect)}`}>
              {row.netEffect !== null ? signed(row.netEffect) : '—'}
            </span>
          </div>
        </div>

        {row.netEffect !== null && (
          <EffectBar value={row.netEffect} interval={row.netInterval} />
        )}

        <div className="stat-reaction-meta">
          <span>
            タグ後 <b>{signed(row.tagMeanDelta)}</b>
          </span>
          <span>・</span>
          <span>
            自然回復 <b>{signed(row.baselineMeanDelta)}</b>
          </span>
          <span>・</span>
          <span>比較 {row.matchedCount}回</span>
          {row.improvedShare !== null && (
            <>
              <span>・</span>
              <span>改善 {pct(row.improvedShare)}</span>
            </>
          )}
        </div>
      </summary>

      <div className="stat-reaction-body">
        <div className="stat-compare-trio">
          <div>
            <span>タグありの変化</span>
            <strong>{signed(row.tagMeanDelta)}</strong>
          </div>
          <div>
            <span>同条件の自然回復</span>
            <strong>{signed(row.baselineMeanDelta)}</strong>
          </div>
          <div>
            <span>上乗せ差（目安）</span>
            <strong className={toneClass(row.netEffect)}>{signed(row.netEffect)}</strong>
            {row.netInterval && (
              <small>
                幅 {signed(row.netInterval[0], 1)} 〜 {signed(row.netInterval[1], 1)}
              </small>
            )}
          </div>
        </div>

        {row.pairedCount > 0 && (
          <div className="stat-outcome-bar-wrap">
            <div className="stat-outcome-bar" aria-hidden="true">
              <span
                className="is-good"
                style={{ width: `${(row.improvedShare ?? 0) * 100}%` }}
              />
              <span
                className="is-flat"
                style={{ width: `${(row.unchangedShare ?? 0) * 100}%` }}
              />
              <span
                className="is-bad"
                style={{ width: `${(row.worsenedShare ?? 0) * 100}%` }}
              />
            </div>
            <div className="stat-outcome-labels">
              <span>改善（+0.5以上） {pct(row.improvedShare)}</span>
              <span>横ばい {pct(row.unchangedShare)}</span>
              <span>悪化 {pct(row.worsenedShare)}</span>
            </div>
          </div>
        )}

        {activeStrata.length > 0 && (
          <div className="stat-subtable-wrap">
            <h4>スタート体調ごとの内訳</h4>
            <table className="stat-table">
              <thead>
                <tr>
                  <th>開始時</th>
                  <th>タグ後</th>
                  <th>自然回復</th>
                  <th>差</th>
                </tr>
              </thead>
              <tbody>
                {activeStrata.map((s) => (
                  <tr key={s.startRating}>
                    <td>
                      評価{s.startRating} <small>({s.tagCount}回)</small>
                    </td>
                    <td>{signed(s.tagMeanDelta, 1)}</td>
                    <td>
                      {signed(s.baselineMeanDelta, 1)}{' '}
                      {s.baselineCount > 0 && <small>({s.baselineCount})</small>}
                    </td>
                    <td className={toneClass(s.netEffect)}>{signed(s.netEffect, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {row.episodes.length > 0 && (
          <div className="stat-episodes">
            <h4>最近の前後ペア（直近{row.episodes.length}件）</h4>
            <ul>
              {row.episodes.slice(0, 8).map((ep) => (
                <li key={`${ep.id}-${ep.at}`}>
                  <span className="ep-time">{formatEpisodeTime(ep.at, local)}</span>
                  <span className="ep-elapsed">{formatElapsed(ep.elapsedMinutes)}</span>
                  <span className="ep-change">
                    {ep.startRating.toFixed(ep.elapsedMinutes === null ? 1 : 0)} →{' '}
                    {ep.followRating.toFixed(1)}
                  </span>
                  <strong className={toneClass(ep.delta)}>{signed(ep.delta, 1)}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}

        {missingFollows > 0 && row.pairedCount < 5 && (
          <p className="stat-hint">
            全{row.totalTagEvents}件のうち、この時間窓に後続記録があるのは{row.pairedCount}
            件です。服薬や行動から1〜3時間後にもう1回体調を記録すると変化が測りやすくなります。
          </p>
        )}
      </div>
    </details>
  );
}

export default function ShortTermTab({
  analysis,
  window,
  onWindow,
  focusedTag,
  onClearFocus,
  catalog,
  local,
}: {
  analysis: ShortTermOverview;
  window: ShortTermWindow;
  onWindow: (next: ShortTermWindow) => void;
  focusedTag: string | null;
  onClearFocus: () => void;
  catalog: Catalog;
  local: boolean;
}) {
  const currentWindow = SHORT_TERM_WINDOWS.find((w) => w.id === window) ?? SHORT_TERM_WINDOWS[0];
  const visibleRows = focusedTag
    ? analysis.tags.filter((t) => t.tag === focusedTag)
    : analysis.tags;

  return (
    <div className="stat-stack">
      <div className="stat-period-bar" role="group" aria-label="反応を見る時間窓">
        {SHORT_TERM_WINDOWS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={window === item.id ? 'is-active' : ''}
            aria-pressed={window === item.id}
            onClick={() => onWindow(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="stat-lead">
        {currentWindow.description}。<b>同じスタート体調</b>
        でタグなしだった回の自然回復と比べ、上乗せ分を算出します（0付近は自然回復と大差なし）。
      </p>

      {focusedTag && (
        <div className="stat-focus-chip">
          <span>絞り込み中：{focusedTag}</span>
          <button type="button" onClick={onClearFocus}>
            すべて表示
          </button>
        </div>
      )}

      {visibleRows.length === 0 ? (
        <div className="stat-card">
          <p className="stat-empty-inline">
            対象のタグ記録がありません。記録にタグを付けて、数時間後に体調を記録すると反応が表示されます。
          </p>
        </div>
      ) : (
        visibleRows.map((row, index) => (
          <TagReactionCard
            key={`${row.tag}-${window}`}
            row={row}
            catalog={catalog}
            local={local}
            defaultOpen={focusedTag === row.tag || (focusedTag === null && index === 0)}
          />
        ))
      )}

      <p className="stat-note">
        スタート時の体調を揃えることで「調子が悪い時に飲む薬ほど低く見える」歪みを軽減していますが、同時に行った他の行動や体調の波そのものまでは完全に分離できません。体感のバイアスを外す目安としてお使いください。
      </p>
    </div>
  );
}
