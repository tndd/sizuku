import { shiftDay } from '../journal.ts';

export interface StatRecord {
  id: string;
  at: string;
  rating: number;
  ratingExplicit: boolean;
  tags: string[];
  quantities?: Record<string, number>;
}

export interface NormalizedRecord {
  id: string;
  at: string;
  ms: number;
  day: string;
  hour: number;
  weekday: number;
  rating: number;
  tags: string[];
  quantities: Record<string, number>;
}

export interface DayBucket {
  day: string;
  weekday: number;
  records: NormalizedRecord[];
  mean: number;
  min: number;
  max: number;
  tags: Set<string>;
  tagQuantities: Record<string, number>;
}

export interface NormalizedDataset {
  records: NormalizedRecord[];
  days: DayBucket[];
  byDay: Map<string, DayBucket>;
  invalidRecords: number;
  duplicates: number;
  firstDay: string | null;
  lastDay: string | null;
  calendarDays: number;
}

const DAY_MS = 86_400_000;

function isValidCalendarDate(at: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T/.exec(at);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= lengths[month - 1];
}

export function mean(values: readonly number[]): number | null {
  if (!values.length) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function stddev(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const m = mean(values)!;
  let sq = 0;
  for (const v of values) sq += (v - m) ** 2;
  return Math.sqrt(sq / values.length);
}

export function dayDiff(fromDay: string, toDay: string): number {
  return Math.round(
    (Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / DAY_MS,
  );
}

export function weekdayOfDay(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

export function isLowDay(dayMean: number): boolean {
  return dayMean < 2.5;
}

export function isHighDay(dayMean: number): boolean {
  return dayMean >= 3.5;
}

export function hashString(value: string): number {
  let n = 2166136261;
  for (let i = 0; i < value.length; i++) {
    n = Math.imul(n ^ value.charCodeAt(i), 16777619);
  }
  return n >>> 0;
}

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function bootstrapMeanInterval(
  values: readonly number[],
  seed: number,
  iterations = 300,
): [number, number] | null {
  if (values.length < 4) return null;
  const rng = createRng(seed);
  const draws: number[] = [];
  const n = values.length;
  for (let i = 0; i < iterations; i++) {
    let sum = 0;
    for (let j = 0; j < n; j++) {
      sum += values[Math.floor(rng() * n)];
    }
    draws.push(sum / n);
  }
  draws.sort((a, b) => a - b);
  const quantile = (p: number) => {
    const idx = (draws.length - 1) * p;
    const lo = Math.floor(idx);
    return draws[lo] + (draws[Math.ceil(idx)] - draws[lo]) * (idx - lo);
  };
  return [quantile(0.05), quantile(0.95)];
}

export function bootstrapDiffInterval(
  groupA: readonly number[],
  groupB: readonly number[],
  seed: number,
  iterations = 300,
): [number, number] | null {
  if (groupA.length < 4 || groupB.length < 4) return null;
  const rng = createRng(seed);
  const draws: number[] = [];
  const nA = groupA.length;
  const nB = groupB.length;
  for (let i = 0; i < iterations; i++) {
    let sumA = 0;
    for (let j = 0; j < nA; j++) sumA += groupA[Math.floor(rng() * nA)];
    let sumB = 0;
    for (let j = 0; j < nB; j++) sumB += groupB[Math.floor(rng() * nB)];
    draws.push(sumA / nA - sumB / nB);
  }
  draws.sort((a, b) => a - b);
  const quantile = (p: number) => {
    const idx = (draws.length - 1) * p;
    const lo = Math.floor(idx);
    return draws[lo] + (draws[Math.ceil(idx)] - draws[lo]) * (idx - lo);
  };
  return [quantile(0.05), quantile(0.95)];
}

export function trailingMovingAverage(
  days: readonly DayBucket[],
  windowDays = 7,
): (number | null)[] {
  const result: (number | null)[] = [];
  let start = 0;
  for (let i = 0; i < days.length; i++) {
    const cutoff = shiftDay(days[i].day, -(windowDays - 1));
    while (start < i && days[start].day < cutoff) start++;
    let sum = 0;
    const count = i - start + 1;
    for (let j = start; j <= i; j++) sum += days[j].mean;
    result.push(count > 0 ? sum / count : null);
  }
  return result;
}

/**
 * Normalize, validate, and deduplicate records using a single consistent contract.
 * Conflicting content sharing an ID throws; malformed timestamps/ratings are excluded.
 */
export function normalizeRecords(
  records: readonly StatRecord[],
  timeZone: string,
): NormalizedDataset {
  const dayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const hourFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  });

  const formatDay = (ms: number) => {
    const parts = dayFormatter.formatToParts(ms);
    const get = (type: string) => parts.find((p) => p.type === type)!.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  };

  const seen = new Map<string, string>();
  const normalized: NormalizedRecord[] = [];
  let invalidRecords = 0;
  let duplicates = 0;

  for (const record of records) {
    const serialized = JSON.stringify([
      record.at,
      record.rating,
      record.ratingExplicit,
      [...record.tags].sort(),
      Object.entries(record.quantities ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    ]);
    if (seen.has(record.id)) {
      if (seen.get(record.id) !== serialized) {
        throw new Error('同じIDの異なる記録があります。');
      }
      duplicates++;
      continue;
    }
    seen.set(record.id, serialized);

    const ms = Date.parse(record.at);
    if (
      !Number.isFinite(ms) ||
      !isValidCalendarDate(record.at) ||
      !/(Z|[+-]\d\d:\d\d)$/.test(record.at) ||
      !Number.isInteger(record.rating) ||
      record.rating < 1 ||
      record.rating > 5
    ) {
      invalidRecords++;
      continue;
    }

    const day = formatDay(ms);
    const hour = Number(hourFormatter.format(ms)) % 24;
    const rating = record.ratingExplicit ? record.rating : 3;
    const tags = [...new Set(record.tags)];
    const quantities: Record<string, number> = {};
    for (const tag of tags) {
      const q =
        record.quantities && Object.hasOwn(record.quantities, tag) ? record.quantities[tag] : 1;
      quantities[tag] = Number.isFinite(q) && q > 0 ? q : 1;
    }

    normalized.push({
      id: record.id,
      at: record.at,
      ms,
      day,
      hour,
      weekday: weekdayOfDay(day),
      rating,
      tags,
      quantities,
    });
  }

  normalized.sort((a, b) => a.ms - b.ms || a.id.localeCompare(b.id));

  const byDay = new Map<string, DayBucket>();
  for (const rec of normalized) {
    let bucket = byDay.get(rec.day);
    if (!bucket) {
      bucket = {
        day: rec.day,
        weekday: rec.weekday,
        records: [],
        mean: 0,
        min: 5,
        max: 1,
        tags: new Set<string>(),
        tagQuantities: {},
      };
      byDay.set(rec.day, bucket);
    }
    bucket.records.push(rec);
    bucket.min = Math.min(bucket.min, rec.rating);
    bucket.max = Math.max(bucket.max, rec.rating);
    for (const tag of rec.tags) {
      bucket.tags.add(tag);
      bucket.tagQuantities[tag] = (bucket.tagQuantities[tag] ?? 0) + (rec.quantities[tag] ?? 1);
    }
  }

  const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
  for (const d of days) {
    d.mean = mean(d.records.map((r) => r.rating))!;
  }

  const firstDay = days[0]?.day ?? null;
  const lastDay = days.at(-1)?.day ?? null;
  const calendarDays = firstDay && lastDay ? dayDiff(firstDay, lastDay) + 1 : 0;

  return {
    records: normalized,
    days,
    byDay,
    invalidRecords,
    duplicates,
    firstDay,
    lastDay,
    calendarDays,
  };
}
