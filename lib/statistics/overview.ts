import { shiftDay } from '../journal.ts';
import {
  dayDiff,
  isHighDay,
  isLowDay,
  mean,
  normalizeRecords,
  stddev,
  trailingMovingAverage,
  type NormalizedDataset,
  type StatRecord,
} from './records.ts';

export type OverviewPeriod = '14d' | '30d' | '90d' | 'all';

export const OVERVIEW_PERIODS: readonly { id: OverviewPeriod; label: string; days: number | null }[] = [
  { id: '14d', label: '14日', days: 14 },
  { id: '30d', label: '30日', days: 30 },
  { id: '90d', label: '90日', days: 90 },
  { id: 'all', label: '全期間', days: null },
];

export interface TrendPoint {
  day: string;
  mean: number;
  min: number;
  max: number;
  count: number;
  ma7: number | null;
}

export interface WeekdayRhythm {
  weekday: number;
  label: string;
  days: number;
  mean: number | null;
}

export interface TimeBandRhythm {
  id: string;
  label: string;
  range: string;
  count: number;
  mean: number | null;
}

export interface TagOverviewRow {
  tag: string;
  count: number;
  days: number;
  quantity: number;
  mean: number | null;
  lowDayShare: number | null;
  highDayShare: number | null;
}

export interface OverviewAnalysis {
  period: OverviewPeriod;
  firstDay: string | null;
  lastDay: string | null;
  recordCount: number;
  recordedDays: number;
  calendarDays: number;
  dailyMean: number | null;
  recordMean: number | null;
  dailySd: number | null;
  lowDayShare: number | null;
  highDayShare: number | null;
  bins: [number, number, number, number, number];
  series: TrendPoint[];
  weekdays: WeekdayRhythm[];
  timeBands: TimeBandRhythm[];
  tags: TagOverviewRow[];
  invalidRecords: number;
  duplicates: number;
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;
const TIME_BANDS = [
  { id: 'late', label: '深夜', range: '0–5時', from: 0, to: 6 },
  { id: 'morning', label: '朝', range: '6–11時', from: 6, to: 12 },
  { id: 'afternoon', label: '昼', range: '12–16時', from: 12, to: 17 },
  { id: 'evening', label: '夕方', range: '17–19時', from: 17, to: 20 },
  { id: 'night', label: '夜', range: '20–23時', from: 20, to: 24 },
] as const;

export function analyzeOverviewFromDataset(
  dataset: NormalizedDataset,
  tags: readonly string[],
  period: OverviewPeriod,
): OverviewAnalysis {
  const periodDef = OVERVIEW_PERIODS.find((p) => p.id === period) ?? OVERVIEW_PERIODS[2];
  const anchor = dataset.lastDay;
  const startCutoff =
    anchor && periodDef.days !== null ? shiftDay(anchor, -(periodDef.days - 1)) : null;

  const days = startCutoff
    ? dataset.days.filter((d) => d.day >= startCutoff)
    : dataset.days;
  const records = startCutoff
    ? dataset.records.filter((r) => r.day >= startCutoff)
    : dataset.records;

  const firstDay = days[0]?.day ?? null;
  const lastDay = days.at(-1)?.day ?? null;
  const calendarDays = firstDay && lastDay ? dayDiff(firstDay, lastDay) + 1 : 0;

  const dayMeans = days.map((d) => d.mean);
  const dailyMean = mean(dayMeans);
  const dailySd = stddev(dayMeans);
  const recordMean = mean(records.map((r) => r.rating));
  const lowDayShare = days.length ? days.filter((d) => isLowDay(d.mean)).length / days.length : null;
  const highDayShare = days.length
    ? days.filter((d) => isHighDay(d.mean)).length / days.length
    : null;

  const bins: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const r of records) bins[r.rating - 1]++;

  // Compute 7-day moving average over full dataset so the start of a trailing window is smooth.
  const allMa7 = trailingMovingAverage(dataset.days, 7);
  const ma7ByDay = new Map<string, number | null>();
  dataset.days.forEach((d, idx) => ma7ByDay.set(d.day, allMa7[idx]));

  const series: TrendPoint[] = days.map((d) => ({
    day: d.day,
    mean: d.mean,
    min: d.min,
    max: d.max,
    count: d.records.length,
    ma7: ma7ByDay.get(d.day) ?? null,
  }));

  const weekdays: WeekdayRhythm[] = WEEKDAY_LABELS.map((label, weekday) => {
    const matched = days.filter((d) => d.weekday === weekday);
    return {
      weekday,
      label,
      days: matched.length,
      mean: mean(matched.map((d) => d.mean)),
    };
  });

  const timeBands: TimeBandRhythm[] = TIME_BANDS.map((band) => {
    const matched = records.filter((r) => r.hour >= band.from && r.hour < band.to);
    return {
      id: band.id,
      label: band.label,
      range: band.range,
      count: matched.length,
      mean: mean(matched.map((r) => r.rating)),
    };
  });

  const allTags = [...new Set([...tags, ...records.flatMap((r) => r.tags)])];
  const tagRows: TagOverviewRow[] = allTags
    .map((tag) => {
      const tagRecords = records.filter((r) => r.tags.includes(tag));
      const tagDays = days.filter((d) => d.tags.has(tag));
      const quantity = tagRecords.reduce((sum, r) => sum + (r.quantities[tag] ?? 1), 0);
      return {
        tag,
        count: tagRecords.length,
        days: tagDays.length,
        quantity,
        mean: mean(tagDays.map((d) => d.mean)),
        lowDayShare: tagDays.length
          ? tagDays.filter((d) => isLowDay(d.mean)).length / tagDays.length
          : null,
        highDayShare: tagDays.length
          ? tagDays.filter((d) => isHighDay(d.mean)).length / tagDays.length
          : null,
      };
    })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'ja'));

  return {
    period,
    firstDay,
    lastDay,
    recordCount: records.length,
    recordedDays: days.length,
    calendarDays,
    dailyMean,
    recordMean,
    dailySd,
    lowDayShare,
    highDayShare,
    bins,
    series,
    weekdays,
    timeBands,
    tags: tagRows,
    invalidRecords: dataset.invalidRecords,
    duplicates: dataset.duplicates,
  };
}

export function analyzeOverview(
  records: readonly StatRecord[],
  tags: readonly string[],
  options: { timeZone: string; period: OverviewPeriod },
): OverviewAnalysis {
  const dataset = normalizeRecords(records, options.timeZone);
  return analyzeOverviewFromDataset(dataset, tags, options.period);
}
