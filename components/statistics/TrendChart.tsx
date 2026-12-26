'use client';
import type { TrendPoint } from '../../lib/statistics/overview';
import type { LongTermTimelinePoint } from '../../lib/statistics/long-term';

function formatShortDay(day: string): string {
  const [, m, d] = day.split('-');
  return `${Number(m)}/${Number(d)}`;
}

function ratingColorFor(value: number, colors: readonly string[]): string {
  const idx = Math.max(0, Math.min(4, Math.round(value) - 1));
  return colors[idx] ?? colors[2];
}

export function TrendChart({
  series,
  colors,
}: {
  series: readonly TrendPoint[];
  colors: readonly string[];
}) {
  if (!series.length) return null;

  const width = 560;
  const height = 168;
  const pad = { top: 14, right: 12, bottom: 26, left: 26 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xOf = (i: number) =>
    series.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (series.length - 1)) * plotW;
  const yOf = (val: number) => pad.top + ((5 - val) / 4) * plotH;

  const maPoints = series
    .map((p, i) => (p.ma7 !== null ? { x: xOf(i), y: yOf(p.ma7) } : null))
    .filter((p): p is { x: number; y: number } => p !== null);

  const linePath = maPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    maPoints.length > 1
      ? `${linePath} L${maPoints[maPoints.length - 1].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} L${maPoints[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const labelIndices =
    series.length <= 2
      ? series.map((_, i) => i)
      : [0, Math.floor((series.length - 1) / 2), series.length - 1];

  return (
    <div className="stat-chart-wrap">
      <svg
        className="stat-trend-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`体調の推移グラフ（${series.length}日分）`}
      >
        {[1, 2, 3, 4, 5].map((level) => {
          const y = yOf(level);
          return (
            <g key={level}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                className={level === 3 ? 'chart-grid-mid' : 'chart-grid-line'}
              />
              <text x={pad.left - 8} y={y + 3.5} className="chart-axis-text" textAnchor="end">
                {level}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} className="chart-area-fill" />}

        {series.map((p, i) => {
          const cx = xOf(i);
          const cy = yOf(p.mean);
          return (
            <g key={p.day}>
              {p.max > p.min && (
                <line
                  x1={cx}
                  x2={cx}
                  y1={yOf(p.max)}
                  y2={yOf(p.min)}
                  className="chart-range-stem"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={series.length > 60 ? 2.1 : 3.2}
                fill={ratingColorFor(p.mean, colors)}
                opacity={series.length > 90 ? 0.65 : 0.9}
              >
                <title>{`${p.day} 平均 ${p.mean.toFixed(1)}（${p.count}件）`}</title>
              </circle>
            </g>
          );
        })}

        {linePath && <path d={linePath} className="chart-ma-line" />}

        {labelIndices.map((idx, pos) => (
          <text
            key={series[idx].day}
            x={xOf(idx)}
            y={height - 6}
            className="chart-axis-text"
            textAnchor={pos === 0 ? 'start' : pos === labelIndices.length - 1 ? 'end' : 'middle'}
          >
            {formatShortDay(series[idx].day)}
          </text>
        ))}
      </svg>
      <div className="stat-chart-legend">
        <span>
          <i className="legend-dot" />
          日ごとの平均
        </span>
        <span>
          <i className="legend-line" />
          7日移動平均
        </span>
      </div>
    </div>
  );
}

export function OverlayTimelineChart({
  timeline,
  splitDay,
  tagLabel,
  tagColor,
  colors,
}: {
  timeline: readonly LongTermTimelinePoint[];
  splitDay: string | null;
  tagLabel: string;
  tagColor: string;
  colors: readonly string[];
}) {
  if (!timeline.length) return null;

  // Show at most the last 180 recorded days on the visual chart for legibility,
  // while keeping splitDay visible if it falls inside the span.
  const visible =
    timeline.length > 180 && (!splitDay || timeline[timeline.length - 180].day <= splitDay)
      ? timeline.slice(-180)
      : timeline;

  const width = 560;
  const topH = 128;
  const barH = 40;
  const gapH = 12;
  const pad = { top: 14, right: 12, bottom: 24, left: 26 };
  const height = pad.top + topH + gapH + barH + pad.bottom;
  const plotW = width - pad.left - pad.right;

  const xOf = (i: number) =>
    visible.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (visible.length - 1)) * plotW;
  const yOf = (val: number) => pad.top + ((5 - val) / 4) * topH;

  const maPath = visible
    .map((p, i) => (p.ma7 !== null ? `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.ma7).toFixed(1)}` : ''))
    .filter(Boolean)
    .join(' ');

  const maxQty = Math.max(...visible.map((p) => p.quantity), 1);
  const barBaseY = pad.top + topH + gapH + barH;
  const barW = Math.max(2, Math.min(8, plotW / Math.max(visible.length, 1) - 1));

  let splitX: number | null = null;
  if (splitDay) {
    const idx = visible.findIndex((p) => p.day >= splitDay);
    if (idx >= 0) splitX = xOf(idx);
  }

  const labelIndices =
    visible.length <= 2
      ? visible.map((_, i) => i)
      : [0, Math.floor((visible.length - 1) / 2), visible.length - 1];

  return (
    <div className="stat-chart-wrap">
      <svg
        className="stat-trend-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`体調の移動平均と${tagLabel}の記録推移`}
      >
        {[1, 3, 5].map((level) => {
          const y = yOf(level);
          return (
            <g key={level}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                className={level === 3 ? 'chart-grid-mid' : 'chart-grid-line'}
              />
              <text x={pad.left - 8} y={y + 3.5} className="chart-axis-text" textAnchor="end">
                {level}
              </text>
            </g>
          );
        })}

        {splitX !== null && (
          <line
            x1={splitX}
            x2={splitX}
            y1={pad.top}
            y2={barBaseY}
            className="chart-split-line"
          />
        )}

        {visible.map((p, i) => (
          <circle
            key={`dot-${p.day}`}
            cx={xOf(i)}
            cy={yOf(p.mean)}
            r={visible.length > 80 ? 1.8 : 2.6}
            fill={ratingColorFor(p.mean, colors)}
            opacity={0.55}
          />
        ))}

        {maPath && <path d={maPath} className="chart-ma-line" />}

        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={barBaseY}
          y2={barBaseY}
          className="chart-grid-line"
        />

        {visible.map((p, i) => {
          if (!p.hasTag) return null;
          const h = Math.max(4, (p.quantity / maxQty) * (barH - 4));
          return (
            <rect
              key={`bar-${p.day}`}
              x={xOf(i) - barW / 2}
              y={barBaseY - h}
              width={barW}
              height={h}
              rx={1.5}
              fill={tagColor}
              opacity={0.85}
            >
              <title>{`${p.day} ${tagLabel} ×${p.quantity}`}</title>
            </rect>
          );
        })}

        {labelIndices.map((idx, pos) => (
          <text
            key={visible[idx].day}
            x={xOf(idx)}
            y={height - 5}
            className="chart-axis-text"
            textAnchor={pos === 0 ? 'start' : pos === labelIndices.length - 1 ? 'end' : 'middle'}
          >
            {formatShortDay(visible[idx].day)}
          </text>
        ))}
      </svg>
      <div className="stat-chart-legend">
        <span>
          <i className="legend-line" />
          体調の7日移動平均
        </span>
        <span>
          <i className="legend-bar" style={{ background: tagColor }} />
          {tagLabel}の記録・数量
        </span>
        {splitX !== null && (
          <span>
            <i className="legend-split" />
            区切り日（{splitDay}）
          </span>
        )}
      </div>
    </div>
  );
}
