import { shiftDay } from '../journal.ts';
import {
  bootstrapDiffInterval,
  dayDiff,
  hashString,
  isHighDay,
  isLowDay,
  mean,
  normalizeRecords,
  stddev,
  trailingMovingAverage,
  type DayBucket,
  type NormalizedDataset,
  type StatRecord,
} from './records.ts';

export type LongTermSpan = 14 | 30 | 60 | null;

export const LONG_TERM_SPANS: readonly { id: string; label: string; days: LongTermSpan }[] = [
  { id: '14', label: '前後14日', days: 14 },
  { id: '30', label: '前後30日', days: 30 },
  { id: '60', label: '前後60日', days: 60 },
  { id: 'all', label: '全期間前後', days: null },
];

export interface PhaseMetrics {
  label: string;
  firstDay: string | null;
  lastDay: string | null;
  recordedDays: number;
  tagDays: number;
  mean: number | null;
  lowDayShare: number | null;
  highDayShare: number | null;
  sd: number | null;
  meanQuantity: number | null;
}

export interface PhaseComparison {
  before: PhaseMetrics;
  after: PhaseMetrics;
  meanDiff: number | null;
  meanInterval: [number, number] | null;
  lowDayShareDiff: number | null;
  highDayShareDiff: number | null;
  sdDiff: number | null;
}

export interface DoseGroup {
  quantity: number;
  days: number;
  mean: number | null;
  lowDayShare: number | null;
  highDayShare: number | null;
}

export interface LongTermTimelinePoint {
  day: string;
  mean: number;
  ma7: number | null;
  hasTag: boolean;
  quantity: number;
}

export interface LongTermTagOption {
  tag: string;
  days: number;
  firstDay: string | null;
  lastDay: string | null;
  distinctQuantities: number;
}

export interface LongTermAnalysis {
  tag: string | null;
  splitDay: string | null;
  spanDays: LongTermSpan;
  tagOptions: LongTermTagOption[];
  timeline: LongTermTimelinePoint[];
  beforeAfter: PhaseComparison | null;
  presence: PhaseComparison | null;
  doseGroups: DoseGroup[];
}

function summarizePhase(
  days: readonly DayBucket[],
  tag: string,
  label: string,
): PhaseMetrics {
  const means = days.map((d) => d.mean);
  const tagged = days.filter((d) => d.tags.has(tag));
  const quantities = tagged.map((d) => d.tagQuantities[tag] ?? 1);
  return {
    label,
    firstDay: days[0]?.day ?? null,
    lastDay: days.at(-1)?.day ?? null,
    recordedDays: days.length,
    tagDays: tagged.length,
    mean: mean(means),
    lowDayShare: days.length ? days.filter((d) => isLowDay(d.mean)).length / days.length : null,
    highDayShare: days.length ? days.filter((d) => isHighDay(d.mean)).length / days.length : null,
    sd: stddev(means),
    meanQuantity: mean(quantities),
  };
}

function comparePhases(
  beforeDays: readonly DayBucket[],
  afterDays: readonly DayBucket[],
  tag: string,
  beforeLabel: string,
  afterLabel: string,
  seedKey: string,
): PhaseComparison {
  const before = summarizePhase(beforeDays, tag, beforeLabel);
  const after = summarizePhase(afterDays, tag, afterLabel);
  const meanDiff =
    before.mean !== null && after.mean !== null ? after.mean - before.mean : null;
  const meanInterval =
    beforeDays.length >= 4 && afterDays.length >= 4
      ? bootstrapDiffInterval(
          afterDays.map((d) => d.mean),
          beforeDays.map((d) => d.mean),
          hashString(seedKey),
        )
      : null;
  return {
    before,
    after,
    meanDiff,
    meanInterval,
    lowDayShareDiff:
      before.lowDayShare !== null && after.lowDayShare !== null
        ? after.lowDayShare - before.lowDayShare
        : null,
    highDayShareDiff:
      before.highDayShare !== null && after.highDayShare !== null
        ? after.highDayShare - before.highDayShare
        : null,
    sdDiff: before.sd !== null && after.sd !== null ? after.sd - before.sd : null,
  };
}

export function defaultSplitDayForTag(
  dataset: NormalizedDataset,
  tag: string,
): string | null {
  if (!dataset.days.length) return null;
  const taggedDays = dataset.days.filter((d) => d.tags.has(tag));
  const firstTagDay = taggedDays[0]?.day;
  // Prefer the day the tag was first started if there is history before it.
  if (firstTagDay && dataset.days.some((d) => d.day < firstTagDay)) {
    return firstTagDay;
  }
  // Otherwise fall back to the midpoint of recorded span (or 30 days back).
  const first = dataset.firstDay!;
  const last = dataset.lastDay!;
  const totalSpan = dayDiff(first, last);
  if (totalSpan >= 60) return shiftDay(last, -29);
  if (totalSpan >= 2) return shiftDay(first, Math.floor(totalSpan / 2));
  return last;
}

export function analyzeLongTermFromDataset(
  dataset: NormalizedDataset,
  tags: readonly string[],
  options: { tag?: string | null; splitDay?: string | null; spanDays?: LongTermSpan } = {},
): LongTermAnalysis {
  const allTags = [...new Set([...tags, ...dataset.records.flatMap((r) => r.tags)])];
  const tagOptions: LongTermTagOption[] = allTags
    .map((tag) => {
      const tagged = dataset.days.filter((d) => d.tags.has(tag));
      const qtySet = new Set(tagged.map((d) => Math.round((d.tagQuantities[tag] ?? 1) * 100) / 100));
      return {
        tag,
        days: tagged.length,
        firstDay: tagged[0]?.day ?? null,
        lastDay: tagged.at(-1)?.day ?? null,
        distinctQuantities: qtySet.size,
      };
    })
    .filter((o) => o.days > 0)
    .sort((a, b) => b.days - a.days || a.tag.localeCompare(b.tag, 'ja'));

  const selectedTag =
    options.tag && tagOptions.some((o) => o.tag === options.tag)
      ? options.tag
      : (tagOptions[0]?.tag ?? null);

  const spanDays: LongTermSpan = options.spanDays === undefined ? 30 : options.spanDays;

  if (!selectedTag || !dataset.days.length) {
    return {
      tag: selectedTag,
      splitDay: null,
      spanDays,
      tagOptions,
      timeline: [],
      beforeAfter: null,
      presence: null,
      doseGroups: [],
    };
  }

  const splitDay =
    options.splitDay && /^\d{4}-\d{2}-\d{2}$/.test(options.splitDay)
      ? options.splitDay
      : defaultSplitDayForTag(dataset, selectedTag);

  const ma7 = trailingMovingAverage(dataset.days, 7);
  const timeline: LongTermTimelinePoint[] = dataset.days.map((d, idx) => ({
    day: d.day,
    mean: d.mean,
    ma7: ma7[idx],
    hasTag: d.tags.has(selectedTag),
    quantity: d.tags.has(selectedTag) ? (d.tagQuantities[selectedTag] ?? 1) : 0,
  }));

  let beforeAfter: PhaseComparison | null = null;
  if (splitDay) {
    const beforeStart = spanDays !== null ? shiftDay(splitDay, -spanDays) : null;
    const afterEnd = spanDays !== null ? shiftDay(splitDay, spanDays - 1) : null;
    const beforeDays = dataset.days.filter(
      (d) => d.day < splitDay && (beforeStart === null || d.day >= beforeStart),
    );
    const afterDays = dataset.days.filter(
      (d) => d.day >= splitDay && (afterEnd === null || d.day <= afterEnd),
    );
    beforeAfter = comparePhases(
      beforeDays,
      afterDays,
      selectedTag,
      '区切り前',
      '区切り後',
      `ba:${selectedTag}:${splitDay}:${spanDays ?? 'all'}`,
    );
  }

  const withTagDays = dataset.days.filter((d) => d.tags.has(selectedTag));
  const withoutTagDays = dataset.days.filter((d) => !d.tags.has(selectedTag));
  const presence = comparePhases(
    withoutTagDays,
    withTagDays,
    selectedTag,
    '記録なしの日',
    '記録ありの日',
    `pres:${selectedTag}`,
  );

  const byDose = new Map<number, DayBucket[]>();
  for (const d of withTagDays) {
    const q = Math.round((d.tagQuantities[selectedTag] ?? 1) * 100) / 100;
    const list = byDose.get(q);
    if (list) list.push(d);
    else byDose.set(q, [d]);
  }
  const doseGroups: DoseGroup[] = [...byDose.entries()]
    .sort(([a], [b]) => a - b)
    .map(([quantity, days]) => ({
      quantity,
      days: days.length,
      mean: mean(days.map((d) => d.mean)),
      lowDayShare: days.length ? days.filter((d) => isLowDay(d.mean)).length / days.length : null,
      highDayShare: days.length ? days.filter((d) => isHighDay(d.mean)).length / days.length : null,
    }));

  return {
    tag: selectedTag,
    splitDay,
    spanDays,
    tagOptions,
    timeline,
    beforeAfter,
    presence,
    doseGroups,
  };
}

export function analyzeLongTerm(
  records: readonly StatRecord[],
  tags: readonly string[],
  options: {
    timeZone: string;
    tag?: string | null;
    splitDay?: string | null;
    spanDays?: LongTermSpan;
  },
): LongTermAnalysis {
  const dataset = normalizeRecords(records, options.timeZone);
  return analyzeLongTermFromDataset(dataset, tags, options);
}
