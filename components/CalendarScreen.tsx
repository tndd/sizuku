'use client';
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { dailyRating, recordRating, shiftDay, type Archive, type RecordItem } from '../lib/model';
import {
  automaticDayScore,
  calendarPreferences,
  comparisonDates,
  COMPARISON_PERIODS,
  relativeColor,
  relativePercentile,
  relativeScale,
  type CalendarPreferences,
} from '../lib/calendar-scoring';
import type { Catalog } from '../lib/tags';
import RatingRangeChart from './RatingRangeChart';
import TagCharts, { type useTagCharts } from './TagCharts';

export default function CalendarScreen({
  data,
  catalog,
  tags,
  today,
  month,
  filter,
  demo,
  dark,
  colors,
  bubbleColors,
  tagCharts,
  recordDay,
  rowsFor,
  onChangeMonth,
  onFilter,
  onSelectDay,
}: {
  data: Archive;
  catalog: Catalog;
  tags: string[];
  today: string;
  month: string;
  filter: string;
  demo: boolean;
  dark: boolean;
  colors: string[];
  bubbleColors: string[];
  tagCharts: ReturnType<typeof useTagCharts>;
  recordDay: (record: RecordItem) => string;
  rowsFor: (day: string) => RecordItem[];
  onChangeMonth: (delta: number) => void;
  onFilter: (tag: string) => void;
  onSelectDay: (day: string) => void;
}) {
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences>(() =>
    calendarPreferences(null),
  );
  const calendarPrefsKey = demo ? 'sizuku-demo-calendar-prefs' : 'sizuku-calendar-prefs';

  useEffect(() => {
    try {
      const raw = localStorage.getItem(calendarPrefsKey);
      setCalendarPrefs(calendarPreferences(raw ? JSON.parse(raw) : null));
    } catch {
      setCalendarPrefs(calendarPreferences(null));
    }
  }, [calendarPrefsKey]);

  function chooseCalendarPrefs(next: CalendarPreferences) {
    setCalendarPrefs(next);
    try {
      localStorage.setItem(calendarPrefsKey, JSON.stringify(next));
    } catch {}
  }

  const recent = useMemo(() => Array.from({ length: 14 }, (_, i) => shiftDay(today, i - 13)), [today]);
  const first = new Date(`${month}-01T12:00:00+09:00`).getUTCDay();
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const calendarNow = new Date();

  const calendarView = useMemo(() => {
    const now = new Date();
    const samples = data.records.map((r) => ({
      id: r.id,
      date: recordDay(r),
      recordedAt: r.at,
      score: recordRating(r),
    }));
    const windowDates = [
      ...new Set([
        ...comparisonDates(month, calendarPrefs.comparisonPeriod, now),
        ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
      ]),
    ];
    const scores = windowDates.map((date) =>
      automaticDayScore(
        date,
        samples,
        now,
        calendarPrefs.halfLifeHours,
        calendarPrefs.badRecordWeight,
        demo,
      ),
    );
    return {
      byDate: new Map(scores.map((s) => [s.date, s])),
      scale: relativeScale(scores, calendarPrefs.mode),
    };
  }, [data, month, length, calendarPrefs, demo, recordDay]);

  const comparisonLabel =
    COMPARISON_PERIODS.find((p) => p.id === calendarPrefs.comparisonPeriod)?.label ?? '';

  return (
    <section className="calendar-screen">
      <div className="surface-card calendar-card">
        <div className="month-heading">
          <h2>
            {month.slice(0, 4)}年 {Number(month.slice(5))}月
          </h2>
          <div className="month-nav">
            <button
              type="button"
              className="icon"
              aria-label="前の月"
              onClick={() => onChangeMonth(-1)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="次の月"
              onClick={() => onChangeMonth(1)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="calendar-toolbar">
          <label className="calendar-tag-filter">
            <span>タグで絞り込み</span>
            <select
              aria-label="カレンダーのタグを選択"
              value={filter}
              onChange={(e) => onFilter(e.target.value)}
            >
              <option value="">すべて</option>
              {tags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>

        <details className="calendar-settings">
          <summary>
            <SlidersHorizontal size={14} aria-hidden="true" />
            色づけ設定
            <span className="calendar-settings-chip">
              {calendarPrefs.colorMode === 'relative' ? `相対・${comparisonLabel}` : '絶対5段階'}
            </span>
          </summary>
          <div className="calendar-settings-body">
            <label>
              <span>色づけ</span>
              <select
                aria-label="カレンダーの色づけ"
                value={calendarPrefs.colorMode}
                onChange={(e) =>
                  chooseCalendarPrefs({
                    ...calendarPrefs,
                    colorMode: e.target.value as CalendarPreferences['colorMode'],
                  })
                }
              >
                <option value="relative">相対評価（期間内の順位）</option>
                <option value="absolute">絶対評価（5段階）</option>
              </select>
            </label>
            <label>
              <span>比較期間</span>
              <select
                aria-label="カレンダーの比較期間"
                value={calendarPrefs.comparisonPeriod}
                onChange={(e) =>
                  chooseCalendarPrefs({
                    ...calendarPrefs,
                    comparisonPeriod: e.target.value as CalendarPreferences['comparisonPeriod'],
                  })
                }
              >
                {COMPARISON_PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>色の感度</span>
              <select
                aria-label="カレンダーの色の感度"
                value={String(calendarPrefs.colorSensitivity)}
                onChange={(e) =>
                  chooseCalendarPrefs({
                    ...calendarPrefs,
                    colorSensitivity: Number(e.target.value),
                  })
                }
              >
                <option value="0.5">弱い</option>
                <option value="1">ふつう</option>
                <option value="2">強い</option>
              </select>
            </label>
            <p className="calendar-settings-note">
              相対評価では比較期間の中での順位を5段階の色系に滑らかに割り当てます。同じ評価の日は同じ色になります。
            </p>
          </div>
        </details>

        <div className="weekdays">
          {'日月火水木金土'.split('').map((d, idx) => (
            <span key={d} className={idx === 0 ? 'is-sunday' : undefined}>
              {d}
            </span>
          ))}
        </div>

        <div className="calendar-grid">
          {Array.from({ length: first }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length }, (_, i) => {
            const day = `${month}-${String(i + 1).padStart(2, '0')}`;
            const rows = rowsFor(day);
            const score = dailyRating(rows, day, calendarNow, demo);
            const count = rows.filter((r) => r.tags.includes(filter)).length;
            const active = filter === '' ? rows.length > 0 : count > 0;
            const dayScore = calendarView.byDate.get(day);
            const relative =
              calendarPrefs.colorMode === 'relative' && dayScore
                ? relativeColor(
                    dayScore,
                    calendarPrefs.mode,
                    calendarView.scale,
                    calendarPrefs.colorSensitivity,
                    dark,
                  )
                : null;
            const percentile =
              calendarPrefs.colorMode === 'relative' && dayScore
                ? relativePercentile(dayScore, calendarPrefs.mode, calendarView.scale)
                : null;
            const rankText =
              percentile === null
                ? ''
                : percentile >= 0.5
                  ? `・${comparisonLabel}の記録日の中で上位${Math.max(1, Math.round((1 - percentile) * 100))}%`
                  : `・${comparisonLabel}の記録日の中で下位${Math.max(1, Math.round(percentile * 100))}%`;

            return (
              <button
                type="button"
                key={day}
                className={`calendar-day ${day === today ? 'today' : ''} ${day > today ? 'future' : ''}`}
                onClick={() => onSelectDay(day)}
                aria-label={`${day} ${rows.length}件${rankText}`}
                title={rankText ? `${day}${rankText}` : undefined}
              >
                <span
                  className={active && score ? 'day-tile' : ''}
                  style={
                    active && score
                      ? { background: relative ?? bubbleColors[score - 1], color: '#222825' }
                      : undefined
                  }
                >
                  {i + 1}
                  {count > 0 && filter !== '' && <small className="badge">×{count}</small>}
                  {!active && score && <i style={{ background: colors[score - 1] }} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="surface-card chart-card">
        <div className="section-heading">
          <h3>直近14日</h3>
          <span className="muted">
            {recent[0].slice(5).replace('-', '/')} – {today.slice(5).replace('-', '/')}
          </span>
        </div>
        <div className="section-heading small">
          <span>その日の評価の範囲</span>
          <span className="legend">
            {colors.map((c, i) => (
              <span key={c}>
                <i style={{ background: c }} />
                {i + 1}
              </span>
            ))}
          </span>
        </div>
        <RatingRangeChart days={recent} rowsFor={rowsFor} colors={colors} />
      </div>

      <div className="surface-card tag-charts-surface">
        <TagCharts
          charts={tagCharts.charts}
          onChange={tagCharts.change}
          ready={tagCharts.ready}
          error={tagCharts.error}
          tags={tags}
          catalog={catalog}
          days={recent}
          rowsFor={rowsFor}
        />
      </div>
    </section>
  );
}
